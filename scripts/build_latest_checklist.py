from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "docs" / "business" / "甲方需提供资料清单_最新流程版.docx"

sections = [
    ("一、订单和产品资料", [
        "订单 Excel 模板或样表，包含订单号、产品编号等字段。",
        "产品编号、产品二维码与订单号的对应清单。每个产品使用独立二维码。",
        "订单样例、产品样例及工序视频样例，供系统配置和验证使用。",
        "生产进度、工序名称、质检、出厂及质保信息的字段和内容。",
        "客户扫码后可查看的订单信息及视频范围；本流程不使用手机号验证。",
    ]),
    ("二、企业微信和小程序", [
        "企业微信和小程序的主体信息、管理员账号及开发配置所需权限。",
        "企业微信客户联系活码的管理权限、接待员工名单及员工分配规则。",
        "现有企业微信入口码或活码资料；如尚未创建，提供管理员权限及接待员工信息。",
        "客户添加企业微信后的欢迎语、推送内容、小程序入口信息，以及菲亚达官方标识和使用授权。",
        "企业微信账号已开通的客户联系、客户来源记录等功能权限信息。",
    ]),
    ("三、品牌和售后资料", [
        "品牌简介、工厂图片或视频、荣誉资质、产品资料和案例资料，以及相关使用授权。",
        "质保规则、客服电话或在线客服联系信息、报修要求及售后处理流程。",
    ]),
    ("四、设备和现场条件", [
        "提供摄像头和现有手持扫码终端，并提供型号、数量及说明资料。",
        "提供摄像头、工位和扫码终端的对应关系及安装位置。",
        "设备安装地址、摄像头和工位位置、现场网络信息。摄像头及手持扫码终端由甲方提供，乙方负责安装调试。",
    ]),
    ("五、后台账号资料", [
        "后台使用人员姓名、岗位及对应权限。",
    ]),
]

doc = Document()
sec = doc.sections[0]
sec.top_margin = Cm(2.0)
sec.bottom_margin = Cm(2.0)
sec.left_margin = Cm(2.4)
sec.right_margin = Cm(2.4)

def font(run, size=10.5, bold=False):
    run.font.name = "宋体"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor(0, 0, 0)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for key in ("ascii", "hAnsi", "eastAsia", "cs"):
        rfonts.set(qn(f"w:{key}"), "宋体")

title = doc.add_paragraph()
title.alignment = 1
title.paragraph_format.space_after = Pt(7)
font(title.add_run("甲方需提供资料清单"), 15, True)

p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(5)
font(p.add_run("本清单按“每个产品一个二维码，扫码进入企业微信并记录产品来源，再进入小程序查询对应订单视频”的流程整理。"))

for heading, items in sections:
    h = doc.add_paragraph()
    h.paragraph_format.space_before = Pt(4)
    h.paragraph_format.space_after = Pt(1)
    h.paragraph_format.keep_with_next = True
    font(h.add_run(heading), 11, True)
    for number, item in enumerate(items, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Cm(0.1)
        p.paragraph_format.space_after = Pt(1)
        p.paragraph_format.line_spacing = 1.05
        font(p.add_run(f"{number}. {item}"))

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(5)
font(p.add_run("以上资料及具体要求根据实际情况而定。"))

for style_name in ("Normal", "Title", "Heading 1", "Heading 2"):
    style = doc.styles[style_name]
    style.font.name = "宋体"
    style.font.color.rgb = RGBColor(0, 0, 0)
    style._element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUT)
