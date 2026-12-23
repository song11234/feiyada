from pathlib import Path
p=Path(r'D:\FeiYaDa\scripts\revise_contract_template.py')
s=p.read_text(encoding='utf-8-sig')
s=s.replace('相关确认记录作为本合同正文的补充约定，不另设附件。','相关确认记录作为本合同正文的补充约定。')
s=s.replace('交付功能不符合合同及附件标准','交付功能不符合本合同约定标准')
p.write_text(s,encoding='utf-8')
