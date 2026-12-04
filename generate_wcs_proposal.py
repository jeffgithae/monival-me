from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
ASSET_DIR = ROOT / 'proposal_assets'
OUT_FILE = ROOT / 'WCS_MEL_Proposal.docx'

NAVY = '#102A43'
BLUE = '#176B87'
TEAL = '#19A58A'
PALE = '#EAF3F7'
INK = '#243B53'
MUTED = '#526779'
WHITE = '#FFFFFF'


def _font(size, bold=False):
    candidates = [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf',
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def _diagram_box(draw, xy, title, lines, fill=PALE, accent=BLUE, width=27):
    x1, y1, x2, y2 = xy
    draw.rounded_rectangle(xy, radius=22, fill=fill, outline='#C7D7E2', width=2)
    draw.rounded_rectangle((x1, y1, x1 + width, y2), radius=12, fill=accent)
    draw.text((x1 + 48, y1 + 24), title, font=_font(25, True), fill=NAVY)
    y = y1 + 67
    for line in lines:
        draw.text((x1 + 48, y), line, font=_font(18), fill=INK)
        y += 31


def _arrow(draw, start, end, color=BLUE, width=5):
    draw.line((start, end), fill=color, width=width)
    import math
    angle = math.atan2(end[1] - start[1], end[0] - start[0])
    size = 17
    left = (end[0] - size * math.cos(angle - .55), end[1] - size * math.sin(angle - .55))
    right = (end[0] - size * math.cos(angle + .55), end[1] - size * math.sin(angle + .55))
    draw.polygon((end, left, right), fill=color)


def create_proposal_diagrams():
    ASSET_DIR.mkdir(exist_ok=True)
    # Architecture is based on the running application and current source tree.
    image = Image.new('RGB', (1800, 1000), WHITE)
    d = ImageDraw.Draw(image)
    d.text((70, 42), 'Evidara | application architecture', font=_font(36, True), fill=NAVY)
    d.text((70, 96), 'Current product components and data boundaries', font=_font(21), fill=MUTED)
    _diagram_box(d, (70, 220, 465, 490), 'People & devices', ['Programme, M&E, finance', 'and leadership teams', 'Browser / installable PWA'], fill='#F4F8FA')
    _diagram_box(d, (570, 185, 1080, 515), 'Angular web application', ['Portfolio, projects and grants', 'Forms, dashboards and reporting', 'Maps and GIS layer workspace', 'Offline queue in browser storage'], accent=BLUE)
    _diagram_box(d, (1210, 185, 1730, 515), 'NestJS API', ['Authentication and tenant context', 'Projects, forms, GIS and reporting', 'Validation, access control and services', 'External integrations / map services'], accent=TEAL)
    _arrow(d, (465, 350), (560, 350)); _arrow(d, (1080, 350), (1200, 350))
    _diagram_box(d, (570, 665, 1080, 900), 'MongoDB', ['Application records and metadata', 'Organization-scoped GIS layers', 'Field events and business data'], fill='#EAF6F3', accent=TEAL)
    _diagram_box(d, (1210, 665, 1730, 900), 'External services', ['Global Forest Watch tiles (optional)', 'OpenStreetMap basemap tiles', 'Identity / other configured APIs'], fill='#F4F8FA', accent=BLUE)
    _arrow(d, (1455, 515), (1455, 650)); _arrow(d, (1210, 435), (1088, 720))
    d.rounded_rectangle((70, 665, 465, 900), radius=22, fill='#F0F7F5', outline='#C7D7E2', width=2)
    d.text((100, 695), 'Offline field capture', font=_font(23, True), fill=NAVY)
    d.text((100, 744), 'Queue activity / GPS event', font=_font(17), fill=INK)
    d.text((100, 775), 'with idempotency key locally', font=_font(17), fill=INK)
    d.text((100, 830), 'Reconnect → sync to API', font=_font(17, True), fill=TEAL)
    _arrow(d, (270, 665), (700, 520), color=TEAL)
    image.save(ASSET_DIR / 'architecture_overview.png')

    image = Image.new('RGB', (1800, 1000), WHITE)
    d = ImageDraw.Draw(image)
    d.text((70, 42), 'From field evidence to management decisions', font=_font(36, True), fill=NAVY)
    d.text((70, 96), 'Current capture, storage and review path; reporting enhancements are identified separately', font=_font(21), fill=MUTED)
    boxes = [
        ((70, 245, 370, 545), '1  Capture', ['Project activity or', 'GPS observation', 'Coordinates, notes,', 'optional photo']),
        ((425, 245, 725, 545), '2  Queue & sync', ['Save locally when', 'offline; retry on', 'reconnection with', 'duplicate protection']),
        ((780, 245, 1080, 545), '3  Validate & store', ['API checks and', 'organization access', 'Structured records in', 'MongoDB']),
        ((1135, 245, 1435, 545), '4  Review', ['Project and map views', 'Status and indicator', 'monitoring; scoped', 'team access']),
        ((1490, 245, 1730, 545), '5  Act & report', ['Dashboards, exports', 'and management', 'follow-up']),
    ]
    for idx, (rect, title, lines) in enumerate(boxes):
        _diagram_box(d, rect, title, lines, fill=PALE if idx in (0, 2, 4) else '#F4F8FA', accent=TEAL if idx == 1 else BLUE, width=15)
    for x in (370, 725, 1080, 1435):
        _arrow(d, (x + 8, 395), (x + 48, 395))
    d.rounded_rectangle((280, 680, 1520, 865), radius=24, fill='#F0F7F5', outline='#A8D8CB', width=2)
    d.text((330, 715), 'Proposed WCS implementation layer', font=_font(25, True), fill=TEAL)
    d.text((330, 765), 'Reporting periods • indicator targets • evidence checks • formal review / approval • donor-specific report packs', font=_font(19), fill=INK)
    d.text((330, 810), 'These are roadmap capabilities and should be confirmed and configured during discovery.', font=_font(17), fill=MUTED)
    image.save(ASSET_DIR / 'data_flow.png')


def add_heading(doc, text, level=1):
    doc.add_heading(text, level=level)


def add_paragraph(doc, text, font_size=11, bold=False, italic=False, align=None):
    p = doc.add_paragraph()
    if align:
        p.alignment = align
    run = p.add_run(text)
    run.font.size = Pt(font_size)
    run.bold = bold
    run.italic = italic
    return p


def add_picture(doc, image_path, width_in=6.4, caption=None):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(image_path), width=Inches(width_in))
    if caption:
        c = doc.add_paragraph(caption)
        c.alignment = WD_ALIGN_PARAGRAPH.CENTER
        for run in c.runs:
            run.font.size = Pt(9)
            run.italic = True


def add_table(doc, rows, cols, data, style='Table Grid'):
    table = doc.add_table(rows=rows, cols=cols)
    table.style = style
    for r_idx, row in enumerate(data):
        for c_idx, value in enumerate(row):
            table.cell(r_idx, c_idx).text = value
            for paragraph in table.cell(r_idx, c_idx).paragraphs:
                paragraph.paragraph_format.space_after = Pt(3)
                for run in paragraph.runs:
                    run.font.size = Pt(9)
                    run.font.name = 'Aptos'
                    if r_idx == 0:
                        run.bold = True
                        run.font.color.rgb = __import__('docx').shared.RGBColor(255, 255, 255)
            if r_idx == 0:
                tc_pr = table.cell(r_idx, c_idx)._tc.get_or_add_tcPr()
                shading = OxmlElement('w:shd')
                shading.set(qn('w:fill'), '12344D')
                tc_pr.append(shading)
    return table


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.space_after = Pt(3)
        p.add_run(item)


def add_numbered(doc, items):
    for item in items:
        p = doc.add_paragraph(style='List Number')
        p.paragraph_format.space_after = Pt(3)
        p.add_run(item)


def build_document():
    create_proposal_diagrams()
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.7)
    section.right_margin = Inches(0.7)

    doc.styles['Normal'].font.name = 'Aptos'
    doc.styles['Normal'].font.size = Pt(10.5)
    doc.styles['Normal'].paragraph_format.space_after = Pt(7)
    doc.styles['Normal'].paragraph_format.line_spacing = 1.08
    for name, size, color in [('Heading 1', 18, '12344D'), ('Heading 2', 13, '176B87')]:
        style = doc.styles[name]
        style.font.name = 'Aptos Display'
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = __import__('docx').shared.RGBColor.from_string(color)
        style.paragraph_format.keep_with_next = True
    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    h = header.add_run('EVIDARA M&E  |  WCS SOLUTION PROPOSAL  |  CONFIDENTIAL')
    h.font.size = Pt(8)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run('Wildlife Conservation Society • Evidara M&E     |     Page ').font.size = Pt(8)
    page_field = OxmlElement('w:fldSimple')
    page_field.set(qn('w:instr'), 'PAGE')
    footer._p.append(page_field)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title.add_run('WCS MEL Solution Proposal')
    run.bold = True
    run.font.size = Pt(30)
    run.font.color.rgb = __import__('docx').shared.RGBColor.from_string('12344D')

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run2 = subtitle.add_run('Evidara M&E platform for programme management, field reporting, donor intelligence, and portfolio governance')
    run2.font.size = Pt(15)
    run2.italic = True

    doc.add_paragraph('Prepared for: Wildlife Conservation Society (WCS)')
    doc.add_paragraph('Proposal by: Evidara M&E')
    doc.add_paragraph('Prepared on: 2026-11-13  |  Version 2.0  |  Confidential')
    doc.add_paragraph('Proposal contact: [Name, title, email and telephone]')
    doc.add_paragraph('Offer validity: [Insert validity period]')
    doc.add_page_break()

    add_heading(doc, 'Proposal contents', level=1)
    add_bullets(doc, [
        '1. Executive Summary', '2. Solution Overview and WCS use cases', '3. Product evidence',
        '4. Functional Architecture and Core Capabilities', '5. M&E and Programme Workflow',
        '6. Delivery Model and Functional Maturity', '7. Adoption, training and support transition',
        '8. Security, governance, data quality and success measures', '9. Risk management and assumptions',
        '10. Commercial structure and implementation recommendation', '11. Delivery team and CVs',
        '12. Conclusion and requested decision', 'Appendix A. WCS discovery and design outputs',
        'Appendix B. Proposed team CVs', 'Appendix C. Product evidence register', 'Appendix D. Proposal completion checklist',
    ])
    doc.add_page_break()

    add_heading(doc, '1. Executive Summary', level=1)
    add_paragraph(doc, 'Evidara is a monitoring, evaluation, and learning platform for organisations that need to connect programme delivery, field evidence, funding, and performance review. The current product demonstrates project and grant management, activity and indicator records, portfolio dashboards, role-based access, GIS mapping, and offline field capture with later synchronisation. These capabilities provide a working foundation for a WCS-specific MEL implementation; they do not imply that WCS data, workflows, or reporting templates have already been configured.')
    add_paragraph(doc, 'The product is relevant to teams managing multiple projects and sites. The dashboard and project screens show portfolio summaries, project status, sector and donor references, and timeline information. The example environment uses illustrative organisation and programme records. During discovery, WCS would confirm its own indicator definitions, reporting calendar, partner access model, evidence requirements, and approval responsibilities.')
    add_paragraph(doc, 'The recommended approach is to configure and validate the current capabilities first, then deliver reporting-period controls, indicator targets, data-quality checks, partner submissions, and donor report workflows in sequenced releases. This makes the boundary between demonstrated product features and proposed WCS-specific implementation clear, and gives WCS review points before the system is relied on for formal reporting.')

    add_heading(doc, '2. Solution Overview', level=1)
    add_paragraph(doc, 'Conservation and development teams often spread operational information across spreadsheets, email, mobile tools, and donor templates. Evidara provides a shared workspace for project, funding, field, and performance records. A WCS implementation would map current sources and workflows first, then decide which information should be migrated, integrated, or retained in its existing system.')
    add_paragraph(doc, 'At the centre of the platform is a project portfolio model that allows users to define programmes, assign donor relationships, track implementation status, review activity records, and measure progress against indicator performance. Project information is naturally connected to the organisation, the relevant donors, grant budgets, and workforce responsibilities. The solution is built around the realities of multi-site, multi-stakeholder programmes, where status needs to be monitored in real time and decisions must be evidenced by recent activity, field data, and reporting logic.')
    add_paragraph(doc, 'This creates a strong operational baseline for WCS. The platform can support strategic planning, activity execution, stewardship of donor commitments, and internal governance. It can also serve as a foundation for more advanced features such as reporting period management, results validation, indicator target tracking, and outcome narrative generation. In this sense, Evidara is not only a tool for data collection; it is a management information system that supports accountability and adaptive management.')
    add_heading(doc, 'Priority WCS use cases for solution-fit workshops', level=2)
    add_table(doc, 5, 3, [
        ['Use case', 'Illustrative user journey', 'Value to validate with WCS'],
        ['Portfolio review', 'Leadership filters projects by status, geography, sector, donor and reporting risk.', 'Faster identification of projects needing a decision or support.'],
        ['Field activity evidence', 'Field staff select a project, record an activity, capture GPS and evidence, then sync.', 'Less delay between implementation and review, including low-connectivity work.'],
        ['Indicator review', 'M&E staff compare reported values and disaggregation with targets and supporting records.', 'More consistent definitions and visible completeness gaps.'],
        ['Grant and reporting oversight', 'Programme and finance teams review commitments, period deadlines and report status.', 'Earlier visibility of donor obligations and budget exceptions.'],
    ])
    add_heading(doc, 'Expected project outcomes', level=2)
    add_bullets(doc, [
        'A WCS-approved configuration baseline for programme, project, indicator, grant, partner and site records.',
        'A tested field workflow on the devices and network conditions used by pilot teams.',
        'A reviewed reporting prototype whose definitions and calculations reconcile to WCS-approved examples.',
        'Named WCS process owners, administrator capability and clear operational handover materials.',
    ])

    add_heading(doc, '3. Product evidence', level=1)
    add_paragraph(doc, 'The following screens were captured from the running Evidara demonstration workspace on 13 November 2026. The example organization and programme records are illustrative, not WCS data. These screenshots show working product interfaces; WCS-specific fields, roles, indicators, reporting templates and control settings remain subject to configuration and acceptance.')
    add_paragraph(doc, 'Screens are presented at readable size and labeled individually. Dashboard, project portfolio, donor portfolio, reporting periods and field collection are currently available product views. They demonstrate product readiness at the platform level, not completion of WCS-specific implementation.')
    add_picture(doc, ASSET_DIR / 'screen_dashboard.png', width_in=6.5, caption='Figure 1. Portfolio dashboard — project, beneficiary, indicator, activity and grant summary with programme health and reporting visibility.')
    doc.add_page_break()
    add_picture(doc, ASSET_DIR / 'screen_projects.png', width_in=6.5, caption='Figure 2. Project portfolio — searchable lifecycle list with sector, donor, status, timeline and budget references.')
    doc.add_page_break()
    add_picture(doc, ASSET_DIR / 'screen_donors.png', width_in=6.5, caption='Figure 3. Donor portfolio — donor relationship cards with status, donor type and funding/grant summaries.')
    doc.add_page_break()
    add_picture(doc, ASSET_DIR / 'screen_reporting.png', width_in=6.5, caption='Figure 4. Reporting periods — reporting cycle status, submission state, approval counts, due dates and project-level progress.')
    doc.add_page_break()
    add_picture(doc, ASSET_DIR / 'screen_field_collection.png', width_in=6.5, caption='Figure 5. Field collection — responsive activity capture with project and indicator selection, location details, GPS and evidence fields; the form supports offline save and later synchronization.')

    add_heading(doc, '4. Functional Architecture and Core Capabilities', level=1)
    add_paragraph(doc, 'The current application uses an Angular web client, a NestJS API, and MongoDB persistence. The client includes the dashboard, project workspace, map, GIS import controls, and field capture. API modules handle authentication, organisation context, projects, forms, reporting, and geospatial records. Browser storage holds queued field entries for offline use; queued records synchronise with the API when connectivity returns. The diagram describes the implemented application shape and map integrations; optional services are identified as such.')
    add_paragraph(doc, 'The product connects project planning, activity records, indicators, donor and grant references, budgets, and team access. WCS would define how its strategic frameworks map to these records and which responsibilities belong to project owners, M&E staff, field teams, finance, partners, and leadership. The architecture provides a basis for those controls; the WCS permission matrix remains a discovery deliverable.')
    add_paragraph(doc, 'The product also includes donor, grant, budget, and exchange-rate functions. WCS-specific financial controls, reconciliations, reporting formats, and role assignments should be mapped during implementation before being treated as approved operating procedures.')
    add_heading(doc, 'Application and data boundaries', level=2)
    add_bullets(doc, [
        'The Angular client presents role-sensitive workflows and can retain queued field records in browser storage while offline.',
        'The NestJS API is the application boundary for authentication, organization context, business validation and data access.',
        'MongoDB stores organization-scoped application records and spatial metadata. Current raster/map services are integrations, not part of the primary database.',
        'GIS imports and field observations must be reviewed against WCS data governance, licensing and sensitivity rules before production use.',
        'Hosting, backup retention, disaster recovery, SSO and data residency remain deployment decisions for WCS and Evidara to confirm.',
    ])
    add_picture(doc, ASSET_DIR / 'architecture_overview.png', width_in=6.5, caption='Figure 6. Current application architecture — Angular client, NestJS API, MongoDB, local offline queue and external map services. GFW access depends on configuration and credentials.')
    doc.add_page_break()
    add_picture(doc, ASSET_DIR / 'data_flow.png', width_in=6.5, caption='Figure 7. Field evidence lifecycle — capture through review; the shaded panel identifies proposed WCS reporting controls.')

    add_heading(doc, '5. M&E and Programme Workflow', level=1)
    add_paragraph(doc, 'The current workflow supports project activity logging, indicator references, GPS capture, optional photo evidence, map display, and offline queue synchronisation. Project portfolio screens expose lifecycle status and timeline information. These functions provide operational visibility; WCS should validate indicator semantics and reporting calculations against its own framework before using outputs as formal results.')
    add_paragraph(doc, 'The intended operating model begins with strategic intent and ends with evidence-informed decisions. Project planning establishes scope; field entries capture implementation; indicator records and map views support monitoring; dashboards and exports support review. Formal period-based aggregation, evidence validation, partner submission, and donor approval workflows are proposed implementation work and should be specified with WCS.')
    add_paragraph(doc, 'In terms of operational value, this matters because donor and board audiences increasingly expect programme teams to demonstrate not only implementation activity but also evidence of contribution, expenditure against plan, and management response to risks. Evidara addresses this expectation by providing a system that treats implementation, governance, and reporting as interlinked processes rather than disconnected administrative tasks.')
    add_heading(doc, 'Proposed end-to-end operating cycle', level=2)
    add_table(doc, 7, 3, [
        ['Step', 'Responsible role', 'Control / system output'],
        ['1. Define plan and framework', 'Programme owner and M&E lead', 'Approved project scope, indicator dictionary, target and data source.'],
        ['2. Deliver and capture', 'Project and field teams', 'Activity or observation with project reference, date, location and evidence.'],
        ['3. Validate submission', 'M&E reviewer / project manager', 'Completeness checks, questions, correction status and review history.'],
        ['4. Assess indicator result', 'Indicator owner', 'Period value, disaggregation, calculation and linked evidence.'],
        ['5. Review performance', 'Management / governance roles', 'Portfolio exceptions, risks, explanations and action owners.'],
        ['6. Report and adapt', 'Report owner and decision forum', 'Accepted internal or donor output and recorded management response.'],
    ])
    add_heading(doc, 'Conservation-specific configuration topics', level=2)
    add_paragraph(doc, 'The solution-fit process will map WCS monitoring practice to the platform without assuming a single measurement model for all conservation programmes. For each proposed indicator or spatial measure, WCS should define the unit, denominator, source, frequency, disaggregation, geographic reference, method, responsible owner and evidence standard. Indicators based on remote sensing, patrol data, biological monitoring or partner surveys may need different validation and calculation paths. These method choices will be documented with WCS subject-matter experts.')

    add_heading(doc, '6. Delivery Model and Functional Maturity', level=1)
    add_paragraph(doc, 'The product is a credible foundation, while a WCS-grade deployment requires configuration and validation against WCS operating rules. Existing project, field capture, GIS, grant, dashboard, and role-management functions can be assessed in discovery. Reporting periods, period targets, partner workflows, data quality controls, and donor report automation are roadmap items in this proposal, not claims of completed functionality.')
    add_paragraph(doc, 'The proposed phased model begins with stabilisation and extension of the current platform, followed by operational workflows for reporting and results management, and then by enterprise-grade governance. This makes the implementation manageable, reduces delivery risk, and ensures each release produces visible value. It also aligns with how donor-funded organisations receive new systems: they want a reliable foundation, clear governance, and a defined sequence of capability improvements that can be reviewed at each stage.')

    add_paragraph(doc, 'The delivery plan is intentionally gated: requirements and source data are agreed first, configured workflows are reviewed by users, and reporting is enabled only after WCS validates representative results. The schedule below is an indicative planning baseline, not a fixed commitment before discovery.')
    roadmap = [
        ['0. Mobilize and discover', 'Weeks 1–3', 'Stakeholder workshops, workflow and data inventory, scope and acceptance definition.', 'Approved solution-fit pack, prioritized backlog and pilot scope.'],
        ['1. Configure foundation', 'Weeks 4–7', 'Organization structure, project fields, roles, reference lists, dashboard and project views.', 'Configuration walkthrough and role/access review.'],
        ['2. Results and reporting', 'Weeks 8–12', 'Indicator dictionary, periods, target/result model, calculations and report prototypes.', 'Reconciled worked examples and reporting design acceptance.'],
        ['3. Field, GIS and migration', 'Weeks 13–16', 'Forms, offline/device pilot, approved spatial layers, sample import and reconciliation.', 'Pilot feedback, GIS sign-off and accepted migration sample.'],
        ['4. UAT and controlled rollout', 'Weeks 17–20', 'User acceptance, issue closure, training, operational readiness and launch decision.', 'Signed acceptance record, handover and rollout authorization.'],
        ['5. Stabilization', 'Post-launch', 'Hypercare, support transition, usage review and prioritized improvement backlog.', 'Stabilization review and support ownership.'],
    ]
    add_table(doc, rows=7, cols=4, data=[['Stage', 'Indicative window', 'Core activities', 'Exit evidence']] + roadmap)
    add_heading(doc, 'Work packages and tangible deliverables', level=2)
    work = [
        ['Discovery and solution fit', 'Current-state workflow map; stakeholder and role map; indicator/report inventory; data and GIS inventory; prioritized scope; acceptance plan.'],
        ['Configuration', 'WCS workspace configuration; programme/project fields; roles; reference values; dashboard and workflow settings; configuration register.'],
        ['Results and reporting', 'Approved indicator dictionary; calculation examples; reporting period configuration; validation rules; report prototypes; review-state design.'],
        ['Data migration and integrations', 'Source mapping; profile results; migration sample; reconciliation report; cutover/rollback plan; integration specifications.'],
        ['Field and geospatial pilot', 'Field form specification; target-device offline pilot; GIS layer standards; access review; field guide and pilot findings.'],
        ['UAT, training and handover', 'Role-based test scripts; issue and decision log; training sessions; administrator and user guides; operational handover pack.'],
    ]
    add_table(doc, rows=7, cols=2, data=[['Work package', 'Deliverables']] + work)
    add_heading(doc, 'Governance and decision gates', level=2)
    add_table(doc, rows=5, cols=3, data=[
        ['Gate', 'Decision', 'Required approval'],
        ['Discovery exit', 'Confirm scope, assumptions, data ownership, hosting and acceptance measures.', 'WCS sponsor and product owner'],
        ['Configuration review', 'Accept roles, project structure, forms and core navigation.', 'WCS product owner and representatives'],
        ['Reporting validation', 'Reconcile indicator calculations and donor report examples.', 'WCS M&E and reporting owners'],
        ['Pilot exit', 'Authorize rollout, accept with conditions, or defer pending remediation.', 'WCS steering group'],
    ])

    add_heading(doc, '7. Adoption, training and support transition', level=1)
    add_paragraph(doc, 'Adoption is planned alongside configuration, not left until the end of the project. WCS will nominate a product owner, data owners and operational champions for each user group. Those representatives will review terminology, forms and reports during delivery and participate in acceptance. Training will use WCS workflows and responsibilities, with a train-the-trainer option for teams distributed across offices and field locations.')
    add_table(doc, rows=5, cols=3, data=[
        ['Audience', 'Training focus', 'Handover material'],
        ['System administrators', 'User lifecycle, roles, reference data, configuration and issue triage.', 'Administrator guide and configuration register'],
        ['M&E specialists', 'Indicator definitions, result review, quality exceptions and reporting periods.', 'MEL operations guide and worked examples'],
        ['Project managers', 'Portfolio review, activity follow-up, status and management action.', 'Manager quick reference and walkthrough'],
        ['Field / partner users', 'Form capture, GPS/evidence handling, offline queue and sync recovery.', 'Field job aid and support contact path'],
    ])
    add_heading(doc, 'Support and operational handover', level=2)
    add_paragraph(doc, 'Before pilot launch, WCS and Evidara will agree support ownership, severity definitions, response windows, escalation paths, maintenance communications and environment access. A stabilization period will review real-use issues and user feedback. Ongoing service levels and subscription support will be specified in the final commercial offer.')

    add_heading(doc, '8. Security, governance and data quality', level=1)
    add_paragraph(doc, 'The application uses organization-scoped access and role-based controls to separate customer workspaces and restrict functions. WCS should confirm its user roles, project and partner boundaries, data retention expectations, and review responsibilities during security and workflow discovery. The proposal does not assume a WCS-specific authorization matrix has been approved.')
    add_paragraph(doc, 'The application includes reporting-period, review and audit-related modules. WCS-specific approval stages, immutable sign-off expectations, evidence requirements and retention rules must be confirmed in discovery. The project will document the resulting rules and test the agreed access boundaries and review paths before production reporting.')
    add_table(doc, rows=6, cols=3, data=[
        ['Control area', 'Proposed WCS control', 'Approval / evidence'],
        ['Identity and access', 'Role matrix, account lifecycle, privileged access and periodic access review.', 'WCS ICT approval; access test records'],
        ['Project and partner scope', 'Organization, project and partner visibility rules.', 'Permission matrix and role-based UAT'],
        ['Data quality', 'Required fields, validation, duplicates, stale submissions and correction workflow.', 'Rule catalogue; M&E acceptance'],
        ['Review and audit', 'Traceable changes, reviewer decisions and report sign-off where required.', 'Audit samples and accepted approval process'],
        ['Privacy and retention', 'Minimum personal data, restricted geographies, retention and deletion rules.', 'WCS data-protection review'],
    ])
    add_heading(doc, 'Quality assurance and success measures', level=2)
    add_paragraph(doc, 'Acceptance will be based on representative WCS examples and agreed criteria, not on a generic readiness claim. Numeric targets will be set after baselining current practice and source data.')
    add_table(doc, rows=6, cols=3, data=[
        ['Measure', 'Proposed definition', 'Target-setting approach'],
        ['Reporting timeliness', 'Share of agreed reports completed by internal deadlines.', 'Baseline prior cycles; agree goal with report owners.'],
        ['Indicator completeness', 'Due results with required value, disaggregation and evidence.', 'Profile sources and approve completeness rules.'],
        ['Calculation accuracy', 'Agreed examples reconcile to approved source calculations.', 'Use worked examples and signed-off expected values.'],
        ['Field sync reliability', 'Queued records synchronize without unresolved errors.', 'Measure during representative device/network pilot.'],
        ['User adoption', 'Use of agreed workflows by each role.', 'Set role-specific measures and review after launch.'],
    ])

    add_heading(doc, '9. Risk management and mitigation', level=1)
    add_paragraph(doc, 'The main delivery risks are fit between existing records and WCS definitions, migration quality, partner adoption, and validation of indicator calculations and reporting outputs. These risks can be managed through discovery, representative data trials, role-based review, and acceptance gates before formal reporting is enabled.')
    add_paragraph(doc, 'Operational risk is reduced when the system is introduced around real business workflows rather than abstract technical features. This includes field reporting quality controls, approval pathways, and donor-aligned reporting windows. Data integrity risk is addressed by strong validation, standardised indicators, and evidence tracking. Financial risk is reduced through grant and budget visibility that can be reconciled with implementation performance. Organisational risk is mitigated by working closely with leadership and programme managers so that adoption reflects actual programmes rather than a generic platform design.')

    risks = [
        ['Risk', 'Impact', 'Mitigation'],
        ['Reporting-period sophistication', 'Could delay donor reporting readiness', 'Implement in structured release with clear approval states and reconciliation steps.'],
        ['Partner and data-collection complexity', 'Could create inconsistent field reporting', 'Design workflow with scoped access and standardised templates.'],
        ['Data quality and evidence gaps', 'May undermine trust in outputs', 'Add validation, stale-data checks, and required evidence indicators.'],
        ['Governance and auditability', 'Creates weak internal controls', 'Introduce audit logs, approvals, lock states, and transparency in report review.'],
    ]
    add_table(doc, rows=5, cols=3, data=risks)
    add_heading(doc, 'Key assumptions and dependencies', level=2)
    add_bullets(doc, [
        'WCS appoints a sponsor, product owner, and named M&E, ICT, GIS, finance and programme representatives.',
        'WCS provides representative data extracts, indicator definitions, donor templates and approved GIS layers under agreed handling controls.',
        'WCS confirms hosting, identity, data residency, privacy and procurement constraints during discovery.',
        'The indicative 20-week plan assumes timely workshops, decisions and user acceptance; delays or scope changes may move dates.',
        'Large-scale historical cleansing, specialist conservation analytics, custom integrations and new partner portals require explicit sizing unless included in the final scope.',
    ])

    add_heading(doc, '10. Commercial structure and implementation recommendation', level=1)
    add_paragraph(doc, 'Evidara should be evaluated as a configurable MEL foundation. The current application offers project and activity management, dashboard visibility, donor and grant references, team access controls, GIS layers, and offline field capture. Discovery should establish which WCS workflows fit existing functions and which require configuration or new development before commercial scope and cost are agreed.')
    add_paragraph(doc, 'The recommended approach is to select a phased implementation in which the first release targets operational stability and the core management needs of WCS, followed by a results- and reporting-focused expansion. This approach balances cost, time to value, and institutional confidence. It also allows WCS to verify that the platform reflects actual organisational workflows before expanding to deeper features such as audit trails, partner portals, geospatial analytics, and automated donor reporting.')
    add_paragraph(doc, 'Final commercial terms will be prepared after WCS confirms user volumes, deployment model, migration sources and volume, integration scope, partner workflows and support expectations. The structure below makes the cost drivers explicit without presenting unsupported fees as a quote.')
    add_table(doc, rows=7, cols=3, data=[
        ['Commercial component', 'Proposed basis', 'Complete in final offer'],
        ['Discovery and solution design', 'Fixed-fee workshop and specification package.', '[Amount, currency, payment terms]'],
        ['Implementation and configuration', 'Milestone-based fees against approved work packages.', '[Amount and milestone schedule]'],
        ['Platform subscription / hosting', 'Agreed user, organization or deployment tier.', '[Tier, inclusions and renewal terms]'],
        ['Data migration / integration', 'Sized by source count, data volume and complexity.', '[Assumptions, caps and unit rates]'],
        ['Support and stabilization', 'Defined hypercare and ongoing service levels.', '[Included period and recurring price]'],
        ['Taxes and expenses', 'As applicable under contract and procurement rules.', '[Applicable treatment]'],
    ])
    add_heading(doc, 'Requested next step', level=2)
    add_paragraph(doc, 'Convene a joint discovery workshop with WCS stakeholders to validate solution fit, appoint decision owners and confirm a pilot scope. Evidara will then submit the final statement of work with confirmed deliverables, schedule, fees, exclusions, service levels and acceptance measures.')

    add_heading(doc, '11. Delivery team and CVs', level=1)
    add_paragraph(doc, 'The following role structure identifies the expertise required for delivery. Named personnel, qualifications, assignments, availability and references must be completed before the proposal is submitted. This draft does not make personal credential claims.')
    add_table(doc, rows=5, cols=3, data=[
        ['Proposed role', 'Primary accountability', 'Named resource'],
        ['Engagement / Project Lead', 'Governance, schedule, scope, risks, WCS coordination and acceptance.', '[Insert name and CV]'],
        ['MEL and Conservation Specialist', 'Indicator framework, results methods, evidence rules and donor reporting fit.', '[Insert name and CV]'],
        ['Solution Architect / Technical Lead', 'Application architecture, security, data model and integrations.', '[Insert name and CV]'],
        ['Implementation and GIS Lead', 'Configuration, spatial workflows, data loading, training and rollout.', '[Insert name and CV]'],
    ])
    add_heading(doc, 'CV profile template', level=2)
    add_table(doc, rows=8, cols=2, data=[
        ['CV field', 'Complete before submission'],
        ['Name and proposed role', '[Insert]'],
        ['Education and relevant certifications', '[Institution, qualification, year]'],
        ['Years and domains of experience', '[MEL, conservation, GIS, data, software delivery]'],
        ['Relevant assignments', '[Client, project, role, dates, outcome and reference]'],
        ['Technical and domain skills', '[Methods, platforms, standards and languages]'],
        ['Responsibilities and availability', '[Map to work packages; allocation and location]'],
        ['Permission to share / references', '[Confirm consent and reference details]'],
    ])

    add_heading(doc, '12. Conclusion and requested decision', level=1)
    add_paragraph(doc, 'Evidara is a functioning MEL platform with visible project, donor, reporting and field collection workflows. The proposal offers WCS a practical route from product fit assessment to a controlled pilot and reviewed rollout. It combines existing platform capability with explicit work to align indicators, data, roles, reporting and geography to WCS requirements.')
    add_paragraph(doc, 'We invite WCS to nominate a sponsor and product owner and schedule the discovery workshops. Those workshops will turn this proposal into a scoped, priced and measurable delivery plan. WCS retains formal approval of its indicator definitions, calculations, access rules and reports before those outputs are relied on for external accountability.')

    doc.add_page_break()
    add_heading(doc, 'Appendix A. WCS discovery and design outputs', level=1)
    add_paragraph(doc, 'These outputs are recommended before implementation scope, effort, and acceptance criteria are fixed.')
    discovery = [
        ['Output', 'Decisions it enables'],
        ['MEL framework and indicator dictionary', 'Definitions, calculations, disaggregation, data sources, owners, and validation rules.'],
        ['Reporting calendar and donor templates', 'Reporting periods, due dates, narrative requirements, review steps, and export formats.'],
        ['Data and GIS inventory', 'Source systems, data quality, migration scope, site hierarchy, geographic layers, and ownership.'],
        ['Role and partner access matrix', 'Who can submit, view, edit, review, approve, and export records at each scope.'],
        ['Security and acceptance criteria', 'Retention, evidence handling, audit expectations, test cases, and readiness sign-off.'],
    ]
    add_table(doc, rows=6, cols=2, data=discovery)

    doc.add_page_break()
    add_heading(doc, 'Appendix B. Proposed team CVs', level=1)
    add_paragraph(doc, 'Insert approved CVs for the named proposed experts after this introduction. Keep each profile focused on relevant assignments, verifiable outcomes, role fit and availability. Confirm permission to share personal information before submission.')
    for role in ['Engagement / Project Lead', 'MEL and Conservation Specialist', 'Solution Architect / Technical Lead', 'Implementation and GIS Lead']:
        doc.add_page_break()
        add_heading(doc, f'CV — {role}', level=2)
        add_paragraph(doc, '[Insert approved CV for the named proposed resource here.]')
        add_table(doc, rows=7, cols=2, data=[
            ['Profile field', 'Complete before submission'],
            ['Name and proposed role', '[Insert]'],
            ['Education and certifications', '[Institution, qualification, year]'],
            ['Relevant assignments and client references', '[Client, project, role, dates, verifiable outcome]'],
            ['Domain and technical skills', '[MEL, conservation, GIS, data, delivery methods]'],
            ['Responsibilities on this engagement', '[Map to work packages and outputs]'],
            ['Availability and permission to share', '[Allocation, location, consent]'],
        ])

    doc.add_page_break()
    add_heading(doc, 'Appendix C. Product evidence register', level=1)
    add_paragraph(doc, 'All product screenshots are from the Evidara demonstration workspace and contain illustrative organization and programme records. They are evidence of current interface capability, not WCS production configuration.')
    add_table(doc, rows=6, cols=3, data=[
        ['Figure', 'Screen / source', 'What it demonstrates'],
        ['1', 'Portfolio dashboard', 'Portfolio KPIs, project health, indicator achievement, grant and reporting summaries.'],
        ['2', 'Project portfolio', 'Project lifecycle filters, donor and sector links, dates and budget references.'],
        ['3', 'Donor portfolio', 'Donor records, status, donor type and portfolio funding references.'],
        ['4', 'Reporting periods', 'Reporting cycle status, overdue periods, approvals and project-level activity progress.'],
        ['5', 'Field collection', 'Activity capture, project and indicator selection, GPS and evidence fields, offline status.'],
    ])
    add_heading(doc, 'Appendix D. Submission completion checklist', level=1)
    add_bullets(doc, [
        'Insert proposal contact, WCS sponsor, offer validity and commercial values.',
        'Name the delivery team and insert their approved CVs in Appendix B.',
        'Confirm whether the indicative 20-week delivery sequence matches WCS procurement and decision calendars.',
        'Review data protection, hosting, data residency, security and service-level statements with WCS ICT/procurement.',
        'Replace or supplement illustrative demo evidence with authenticated WCS pilot screenshots after configuration and approval.',
    ])

    doc.save(str(OUT_FILE))
    return OUT_FILE


if __name__ == '__main__':
    file_path = build_document()
    print(f'Created {file_path}')
