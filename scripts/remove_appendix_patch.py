from pathlib import Path
p=Path(r'D:\FeiYaDa\scripts\revise_contract_template.py')
s=p.read_text(encoding='utf-8-sig')
s=s.replace("h2(' 开发内容及范围'); para('项目功能边界以本合同附件《企业微信及小程序订单查询需求与验收明细表》为准。未在合同及附件列明或未由双方书面确认的功能不属于本次范围，甲方新增需求按本合同第8条办理。')", "h2(' 开发内容及范围'); para('本次开发范围为以下流程及功能，具体实现以双方在本合同正文及后续书面确认的内容为准；未列明或未书面确认的功能不属于本次开发范围，新增需求按本合同第8条办理。'); lines(['扫码及企业微信入口：配置二维码扫码后的企业微信关注/联系路径，具体二维码类型及企业微信能力以甲方现有资质和平台支持为限。','业务消息推送：按双方书面确认的触发条件、推送对象和消息内容，配置或开发业务消息及小程序入口推送。','小程序入口：提供从企业微信消息或约定入口跳转至甲方小程序指定页面的能力。','订单查询：在小程序中按双方确认的身份校验方式查询订单，并展示双方确认的订单字段及状态。','用户身份与权限：按双方确认的用户与订单匹配规则限制查询范围，避免用户查询无权访问的订单。','具体二维码、企业微信主体、小程序AppID、接口、订单字段、身份校验方式、消息触发规则及测试账号，由甲方在本合同约定的资料提供阶段书面提供/确认；相关确认记录作为本合同正文的补充约定，不另设附件。'])")
s=s.replace('按本合同及附件约定完成开发','按本合同约定完成开发')
s=s.replace('按合同及附件进行需求梳理','按合同进行需求梳理')
s=s.replace('本合同及附件标准','本合同约定标准')
s=s.replace('核心验收依据为本合同、附件《企业微信及小程序订单查询需求与验收明细表》及双方书面确认的变更文件。','核心验收依据为本合同第2条约定的项目范围及双方书面确认的需求、测试用例和变更文件。')
s=s.replace('附件《企业微信及小程序订单查询需求与验收明细表》为本合同不可分割的组成部分，与本合同具有同等法律效力。','本合同正文及双方对项目需求、测试用例、变更内容作出的书面确认共同构成项目约定，与本合同具有同等效力。')
start=s.find("p=para('附件：企业微信及小程序订单查询需求与验收明细表'")
end=s.find('# Add explicit legal numbering', start)
if start<0 or end<0: raise SystemExit(f'appendix block not found {start} {end}')
s=s[:start]+s[end:]
# No appendix-specific numbering should be needed; signing page remains the final section.
s=s.replace("if main_no is None:\n   title=re.sub(r'^\\d+\\.\\s*','',title)\n   sub_no+=1; hp.text=f'附件一 第{sub_no}项 {title}'\n  else:", "if main_no is None:\n   hp.text=title\n  else:")
p.write_text(s,encoding='utf-8')
