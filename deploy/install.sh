#!/usr/bin/env bash
# Run as root from an unpacked, locally built release.
set -Eeuo pipefail
[[ $(id -u) -eq 0 ]] || { echo 'Run as root'; exit 1; }
release=$(pwd -P)
[[ "$release" == /opt/feiyada/releases/* ]] || { echo 'Release must be under /opt/feiyada/releases/'; exit 1; }
[[ -f "$release/package-lock.json" && -f "$release/server/index.mjs" ]] || { echo 'Incomplete API release'; exit 1; }
[[ -x /opt/feiyada/runtime/bin/node ]] || { echo 'Install independent Node.js 24 runtime first'; exit 1; }
/opt/feiyada/runtime/bin/node -e 'if(+process.versions.node.split(".")[0]<24) process.exit(1)'
id feiyada &>/dev/null || useradd --system --home-dir /var/lib/feiyada --shell /sbin/nologin feiyada
install -d -m 0750 -o feiyada -g feiyada /var/lib/feiyada /var/lib/feiyada/data /var/lib/feiyada/uploads
install -d -m 0700 /var/backups/feiyada
[[ -f /etc/feiyada.env ]] || install -m 0600 deploy/production.env.example /etc/feiyada.env
# No native dependencies or install hooks are required by the current production dependencies.
PATH=/opt/feiyada/runtime/bin:$PATH /usr/local/bin/npm ci --omit=dev --ignore-scripts --no-audit --no-fund
chown -R root:root "$release"
chmod 0755 "$release/deploy/backup.sh"
previous=$(readlink /opt/feiyada/current || true)
was_active=false
if systemctl is-active --quiet feiyada.service; then
  was_active=true
  /opt/feiyada/current/deploy/backup.sh
  systemctl stop feiyada.service
fi
rollback() {
  if [[ -n "$previous" ]]; then
    ln -sfn "$previous" /opt/feiyada/current
    if "$was_active"; then systemctl restart feiyada.service; fi
  fi
}
trap rollback ERR
ln -sfn "$release" /opt/feiyada/current
install -m 0644 deploy/feiyada.service deploy/feiyada-backup.service deploy/feiyada-backup.timer deploy/feiyada-certificate-renew.service deploy/feiyada-certificate-renew.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now feiyada.service
ready=false
for ((attempt=0; attempt<30; attempt++)); do
  if curl -fsS --max-time 2 http://127.0.0.1:5188/api/health >/dev/null; then ready=true; break; fi
  sleep 1
done
"$ready" || { journalctl -u feiyada -n 30 --no-pager; false; }
# Validate all nginx configuration before making the new listener live.
if [[ -f /etc/nginx/conf.d/feiyada.conf ]]; then
  cp -a /etc/nginx/conf.d/feiyada.conf "$release/previous-nginx.conf"
fi
install -m 0644 deploy/nginx.conf /etc/nginx/conf.d/feiyada.conf
if ! nginx -t; then
  if [[ -f "$release/previous-nginx.conf" ]]; then
    cp -a "$release/previous-nginx.conf" /etc/nginx/conf.d/feiyada.conf
  else
    rm -f /etc/nginx/conf.d/feiyada.conf
  fi
  false
fi
systemctl reload nginx
systemctl enable --now feiyada-backup.timer feiyada-certificate-renew.timer
trap - ERR
echo 'FeiYaDa ready: https://feiyada.112.124.6.232.sslip.io/app'
