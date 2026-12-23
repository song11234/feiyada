#!/usr/bin/env bash
set -Eeuo pipefail
exec 9>/run/lock/feiyada-backup.lock
flock -n 9 || exit 0
was_active=false
if systemctl is-active --quiet feiyada.service; then
  was_active=true
  systemctl stop feiyada.service
fi
restart_app() { if "$was_active"; then systemctl start feiyada.service; fi; }
trap restart_app EXIT
set -a
source /etc/feiyada.env
set +a
/opt/feiyada/runtime/bin/node /opt/feiyada/current/scripts/deploy/backup.mjs
