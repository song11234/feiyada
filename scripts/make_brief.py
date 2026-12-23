from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
out=Path(r'D:\FeiYaDa\菲亚达小程序开发需求与报价简述.docx')
d=Document()
sec=d.sections[0]
sec.top_margin=Inches(.65); sec.bottom_margin=Inches(.62); sec.left_margin=Inches(.78); sec.right_margin=Inches(.78)
# Set readable Chinese-capable typography and clean title style.
for name in ['Normal','Title','Heading 1','Heading 2']:
 s=d.styles[name]
 s.font.name='Arial'
 s._element.rPr.rFonts.set(qn('w:eastAsia'),'宋体' if name=='Normal' else '黑体')
 s.font.color.rgb=RGBColor(32,44,39)
d.styles['Normal'].font.size=Pt(10.5)
d.styles['Normal'].paragraph_format.space_after=Pt(4)
d.styles['Normal'].paragraph_format.line_spacing=1.08
d.styles['Title'].font.size=Pt(19); d.styles['Title'].font.bold=True
d.styles['Heading 1'].font.size=Pt(12.5); d.styles['Heading 1'].font.bold=True; d.styles['Heading 1'].font.color.rgb=RGBColor(49,91,65)
d.styles['Heading 1'].paragraph_format.space_before=Pt(9); d.styles['Heading 1'].paragraph_format.space_after=Pt(3)
# Disable inherited title rule.
tpr=d.styles['Title']._element.get_or_add_pPr(); border=tpr.find(qn('w:pBdr'))
if border is not None: tpr.remove(border)

def para(text='',bold_prefix=None):
 p=d.add_paragraph()
 if bold_prefix and text.startswith(bold_prefix):
  r=p.add_run(bold_prefix); r.bold=True; p.add_run(text[len(bold_prefix):])
 else: p.add_run(text)
 return p

t=d.add_paragraph(style='Title'); t.alignment=WD_ALIGN_PARAGRAPH.CENTER; t.add_run('菲亚达小程序开发需求与报价简述')
p=para('根据菲亚达最初提出的订单溯源、品牌展示和售后服务需求，并结合后续沟通的车间扫码采集设想，整理本期开发范围及费用。')
p.paragraph_format.space_after=Pt(7)

def h(s): d.add_heading(s,level=1)
h('一、项目需求')
para('1. 订单建档与二维码：后台支持单笔录入或 Excel 批量导入订单号；本期不接入 ERP，订单号为建档必填项。系统为每笔订单生成专属二维码，后台更新档案内容后二维码保持有效。')
para('2. 车间扫码采集：操作员使用现有手持扫码终端识别订单号，将生产视频或图片上传并归档到对应订单，可记录工序、采集时间、质检结果等信息。优先评估现有终端能否录像和自动上传；如设备不支持，改用工位共用手机/平板采集，设备兼容情况需在开工前确认。')
para('3. 客户订单溯源：客户使用微信扫描该订单专属二维码，查看对应订单的生产进度、工序视频/图片、质检及出厂、质保信息。不同订单档案相互隔离，不展示其他客户订单。')
para('4. 品牌展示：小程序展示品牌简介、工厂环境、荣誉资质、产品系列和实景案例；相关文字、图片、视频及产品资料由菲亚达提供并可由后台维护。')
para('5. 售后服务：客户可查询质保信息、提交报修并查看处理进度，也可通过电话或在线客服联系厂家；后台支持接收、分派、处理、回填和归档售后记录。')
para('6. 管理后台：管理订单及二维码、工序媒体、品牌内容、案例产品、售后工单和员工账号权限；提供基础订单、访问及售后数据统计。')
para('7. 本期不含 ERP 对接、在线商城/支付、经销商专属端、自助报价及积分活动；后续可另行评估。')

h('二、项目金额')
para('本期开发费用为人民币 10,000 元，按合同约定范围执行。')

h('三、正式版制作周期')
para('预计 30 个工作日。自合同签订、首付款到账，且订单模板、品牌资料、账号及设备测试条件齐备后的次一工作日起计算。微信平台审核及甲方资料、设备准备延误时间不计入开发周期。')

h('四、包含服务')
para('包含需求梳理、系统开发、测试部署、上线协助、操作说明及使用指导；包含验收后首年维护。除合同另行约定外，不交付源代码，开发成果知识产权及使用许可按合同约定执行。')

h('五、后续可能发生的费用')
para('第二年起如继续维护，维护费为人民币 2,000 元/年。服务器、视频存储与流量、短信、微信平台认证或服务费用，以及现有手持终端不兼容时所需的新增设备费用，不含在开发费内；发生前由双方确认。')

h('六、甲方需配合提供')
para('提供小程序主体及账号、品牌和产品素材、订单号 Excel 样表、工序及质检规则、售后流程、管理员/测试账号，以及现有手持扫码终端的品牌型号和测试设备。车间自动录像和上传以设备实测兼容为前提；如需采购设备，另行确认费用。')

# Footer with simple page number.
footer=sec.footer.paragraphs[0]; footer.alignment=WD_ALIGN_PARAGRAPH.CENTER
r=footer.add_run('菲亚达小程序开发需求与报价简述  ·  '); r.font.size=Pt(8); r.font.color.rgb=RGBColor(120,128,122)
f=OxmlElement('w:fldSimple'); f.set(qn('w:instr'),'PAGE'); footer._p.append(f)
# Normalize all paragraph/run font settings, including Chinese glyph fallback.
for p in d.paragraphs:
 for r in p.runs:
  r.font.name='Arial'; r._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'宋体' if p.style.name=='Normal' else '黑体')
d.save(out)
print(out)
