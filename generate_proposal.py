# -*- coding: utf-8 -*-
"""
Script to generate the updated Full Project Proposal PDF:
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import os
import sys
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def draw_page_decorations(self, page_count):
        if self._pageNumber > 1:
            self.saveState()
            self.setFont('Helvetica', 8)
            self.setFillColor(colors.HexColor('#64748b'))
            self.setStrokeColor(colors.HexColor('#cbd5e1'))
            self.setLineWidth(0.5)
            # Running header line & text
            self.line(45, 805, 550, 805)
            self.drawString(45, 810, 'Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff')
            self.drawRightString(550, 810, f'Page {self._pageNumber}')
            
            # Running footer line & text
            self.line(45, 42, 550, 42)
            self.drawString(45, 30, 'Confidential - Working draft for supervisor review and founding-team discussion')
            self.drawRightString(550, 30, 'Version 2.0 (Executive & Operations Edition)')
            self.restoreState()

def build_pdf(filename="Full_Project_Proposal (1).pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=A4,
        leftMargin=45,
        rightMargin=45,
        topMargin=48,
        bottomMargin=52
    )

    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'CoverTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=30,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#0f172a'),
        spaceAfter=15
    )

    subtitle_style = ParagraphStyle(
        'CoverSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=13,
        leading=18,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#1d4ed8'),
        spaceAfter=25
    )

    desc_style = ParagraphStyle(
        'CoverDesc',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=10.5,
        leading=16,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#475569'),
        spaceAfter=40
    )

    meta_style = ParagraphStyle(
        'CoverMeta',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=15,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#334155')
    )

    h1_style = ParagraphStyle(
        'CustomH1',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#0f172a'),
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )

    h2_style = ParagraphStyle(
        'CustomH2',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#1e3a8a'),
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True
    )

    body_style = ParagraphStyle(
        'CustomBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor('#1e293b'),
        spaceAfter=5,
        alignment=TA_JUSTIFY
    )

    bullet_style = ParagraphStyle(
        'CustomBullet',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor('#1e293b'),
        leftIndent=14,
        firstLineIndent=-8,
        spaceAfter=3
    )

    th_style = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7.5,
        leading=9.5,
        textColor=colors.white,
        alignment=TA_LEFT
    )

    td_style = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7.5,
        leading=9.5,
        textColor=colors.HexColor('#0f172a'),
        alignment=TA_LEFT
    )

    td_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7.5,
        leading=9.5,
        textColor=colors.HexColor('#0f172a'),
        alignment=TA_LEFT
    )

    code_style = ParagraphStyle(
        'CodeStyle',
        parent=styles['Normal'],
        fontName='Courier',
        fontSize=7.5,
        leading=9.5,
        textColor=colors.HexColor('#0f172a')
    )

    story = []

    # ==================== COVER PAGE ====================
    story.append(Spacer(1, 150))
    story.append(Paragraph("Project Proposal", title_style))
    story.append(Spacer(1, 10))
    story.append(Paragraph("Human-Governed Autonomous Multi-Agent<br/>Desktop Automation Platform & AI Chief of Staff", title_style))
    story.append(Spacer(1, 15))
    story.append(Paragraph("Full Technical Specification, Multi-Domain Operational Workflows,<br/>Vision-Based 3D Spatial Hand Gesture Control, Predictive Risk Engine, and Startup Plan", subtitle_style))
    story.append(Spacer(1, 25))
    story.append(Paragraph("A Unified Architecture for Executive Briefings, Enterprise Document Automation,<br/>Autonomous Web Research, System Administration, and Safe Engineering Workflows", desc_style))
    story.append(Spacer(1, 80))
    story.append(Paragraph("<b>Version 2.0 (Executive & Operations Full Edition)</b>", meta_style))
    story.append(Spacer(1, 6))
    story.append(Paragraph("Status: Working draft for supervisor review and founding-team discussion", meta_style))
    story.append(Spacer(1, 6))
    story.append(Paragraph("Domains: Artificial Intelligence | Cybersecurity | Human-Computer Interaction | Computer Graphics", meta_style))
    story.append(PageBreak())

    # ==================== CONTENTS ====================
    story.append(Paragraph("Contents", h1_style))
    story.append(Spacer(1, 6))
    toc_items = [
        "1. Executive Summary",
        "2. Problem Statement and Opportunity",
        "3. Objectives and Success Criteria",
        "4. System Overview and Design Principles",
        "5. Multi-Agent Architecture (Detailed)",
        "6. Agent Collaboration Protocol",
        "7. Predictive Risk Intelligence Engine",
        "8. Human-in-the-Loop Governance",
        "9. Execution Layer and Sandboxing",
        "10. Interactive 3D Agent Universe",
        "11. Application Modules and User Flows",
        "12. Technical Architecture and Stack",
        "13. Security Threat Model",
        "14. Evaluation and Experimental Design",
        "15. Development Roadmap and Team Plan",
        "16. Bonus and Unique Features",
        "17. Startup Strategy",
        "18. Risks and Mitigations",
        "19. Ethics, Safety, and Legal Considerations",
        "20. Investor and Demo Pitch Outline",
        "21. System Architecture Plan (Detailed)",
        "22. Conclusion"
    ]
    for item in toc_items:
        story.append(Paragraph(f"<b>{item}</b>", body_style))
        story.append(Spacer(1, 2))
    story.append(PageBreak())

    # ==================== 1. EXECUTIVE SUMMARY ====================
    story.append(Paragraph("1. Executive Summary", h1_style))
    story.append(Paragraph(
        "Most AI assistants today answer questions, draft text, or suggest code, but a person still has to manually carry out the work, verify it, coordinate across apps, and take responsibility when something breaks. As AI systems gain the ability to act on real computers—operating web browsers, navigating ERP portals, processing financial spreadsheets, triaging emails, running terminal commands, and managing local filesystems—the central challenge is no longer agent capability alone. The critical bottleneck is <b>governance, safety, and operational trust</b>: creating a reliable mechanism where an AI agent can execute complex desktop workflows without catastrophic errors, data leakage, or unintended destructive actions.",
        body_style
    ))
    story.append(Paragraph(
        "This project proposes an <b>Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff</b> governed by human oversight. Under the supervision of a central Chief of Staff orchestrator, a team of specialized AI agents divides and executes complex multi-step workflows. A <b>Predictive Risk Intelligence Engine</b> evaluates the consequences of every proposed action before it executes, a <b>Human Approval Gateway</b> enforces granular sign-offs for consequential actions, and a <b>Shadow Workspace</b> ensures that file and data changes remain completely reversible by default. An interactive real-time <b>3D Agent Universe</b> visualizes agent communication, task concurrency, and spatial blast radius in real time, making autonomous operations transparent and explainable at a glance.",
        body_style
    ))
    story.append(Paragraph(
        "Crucially, the platform expands beyond software coding to serve as a comprehensive <b>Executive & Enterprise Desktop Workstation</b> supporting four primary operational modes: (1) <i>Executive Chief of Staff Mode</i> (morning briefings, email triage, and calendar coordination); (2) <i>Enterprise Document & Business Operations Mode</i> (invoice processing, spreadsheet validation, and browser-driven ERP form submission); (3) <i>Autonomous Deep Research & Intelligence Mode</i> (web exploration, competitor benchmarking, and synthesized executive reports); and (4) <i>IT Desktop Administration & Maintenance Mode</i> (disk cleanup, batch file reorganization, and safe system health diagnostics).",
        body_style
    ))
    story.append(Paragraph(
        "As an academic thesis, the project unifies four core Computer Science disciplines: <b>Artificial Intelligence</b> (multi-agent orchestration via LangGraph), <b>Cybersecurity</b> (predictive risk evaluation, AST safety, sandboxing, and tamper-evident audit trails), <b>Human-Computer Interaction</b> (human-in-the-loop governance, approval fatigue protection, explainability), and <b>Computer Graphics</b> (real-time GPU-rendered 3D spatial visualization in Three.js/WebGL). As a venture, it addresses the rapidly surging enterprise demand for accountable, verifiable autonomous AI operations.",
        body_style
    ))
    story.append(Paragraph("<b>Key Differentiators:</b>", body_style))
    story.append(Paragraph("• <b>Predictive Risk Intelligence:</b> Estimates real-world consequences and blast radius before execution, replacing passive post-incident logging.", bullet_style))
    story.append(Paragraph("• <b>Shadow Workspace (Copy-on-Write):</b> Stages document, code, and file changes in an isolated overlay; commits atomically only upon explicit approval.", bullet_style))
    story.append(Paragraph("• <b>Multi-Domain Operational Workspaces:</b> Out-of-the-box support for Executive Chief of Staff duties, ERP/document processing, web research, and system maintenance.", bullet_style))
    story.append(Paragraph("• <b>Earned Autonomy:</b> Dynamically expands an agent's permissions only as its verified success record and trust score accumulate.", bullet_style))
    story.append(Paragraph("• <b>Interactive 3D Agent Universe:</b> Bound directly to real-time backend Socket.IO events, rendering live agent states, message tubes, and threat blast radiuses.", bullet_style))
    story.append(Paragraph("• <b>Tamper-Evident Audit Ledger:</b> Every consequential action, approval, and execution produces a cryptographically signed, SHA-256 hash-chained receipt.", bullet_style))
    story.append(Paragraph("• <b>Vision-Based Spatial Hand Gesture Interaction:</b> Uses standard laptop webcams via Google MediaPipe Hands (60 FPS) to enable touchless 3D spatial rotation, index-finger raycasting, thumbs-up approvals, and instant open-palm emergency stops.", bullet_style))
    story.append(Spacer(1, 6))

    # ==================== 2. PROBLEM STATEMENT AND OPPORTUNITY ====================
    story.append(Paragraph("2. Problem Statement and Opportunity", h1_style))
    story.append(Paragraph("2.1 The Problem", h2_style))
    story.append(Paragraph(
        "Autonomous desktop and browser automation tools currently oscillate between two paralyzing failure modes. <i>Overly cautious agents</i> demand manual confirmation for every trivial step (such as reading a public webpage or opening a harmless log), fatiguing users and defeating the purpose of automation. Conversely, <i>overly permissive agents</i> run unconstrained scripts, send unreviewed external emails, overwrite important business spreadsheets, modify production configurations, or leak sensitive credentials. Both extremes destroy user trust, preventing executives, operational staff, and developers from delegating meaningful real-world work to AI.",
        body_style
    ))
    story.append(Paragraph("2.2 Specific Gaps Addressed", h2_style))
    story.append(Paragraph("• <b>Absence of Pre-Execution Consequence Modeling:</b> Existing agents do not calculate what an action will alter, overwrite, or transmit before running it.", bullet_style))
    story.append(Paragraph("• <b>Single-Agent Generalist Bottleneck:</b> Monolithic agents struggle to plan, cross-validate data, verify calculations, and review security simultaneously.", bullet_style))
    story.append(Paragraph("• <b>All-or-Nothing Oversight:</b> Current tools lack granular controls to pause, inspect intermediate diffs, modify parameters, or roll back partial failures.", bullet_style))
    story.append(Paragraph("• <b>Black-Box Operation:</b> Users observe final outputs without visibility into agent reasoning, tool invocations, or data handoffs.", bullet_style))
    story.append(Paragraph("• <b>Unbounded Privilege:</b> Agents are granted blanket permissions rather than scoped, time-limited, and context-aware capabilities.", bullet_style))
    story.append(Paragraph("2.3 Market Opportunity", h2_style))
    story.append(Paragraph(
        "The market opportunity lies at the convergence of autonomous agency and enterprise governance. While organizations are eager to harness AI for business operations, document workflows, and executive productivity, security and compliance teams prohibit unconstrained desktop agents. By introducing a provably secure governance layer—combining deterministic risk scoring, reversible sandboxes, and intuitive 3D spatial observability—this platform transforms risky autonomous agents into safe, deployable digital colleagues.",
        body_style
    ))
    story.append(PageBreak())

    # ==================== 3. OBJECTIVES AND SUCCESS CRITERIA ====================
    story.append(Paragraph("3. Objectives and Success Criteria", h1_style))
    story.append(Paragraph(
        "The project is structured around six concrete, measurable objectives that form the foundation for academic validation and production readiness.",
        body_style
    ))
    story.append(Spacer(1, 4))

    obj_data = [
        [Paragraph("<b>#</b>", th_style), Paragraph("<b>Objective</b>", th_style), Paragraph("<b>Success Criterion & Validation Metric</b>", th_style)],
        [
            Paragraph("<b>O1</b>", td_bold),
            Paragraph("Multi-Agent Collaborative Problem Solving", td_style),
            Paragraph(">= 75% of complex, multi-step benchmark tasks (Executive, Document, Research, DevOps) completed end-to-end with 4+ collaborating agents.", td_style)
        ],
        [
            Paragraph("<b>O2</b>", td_bold),
            Paragraph("Safe Desktop, Browser, and OS Automation", td_style),
            Paragraph("100% of filesystem, terminal, and browser operations adhere strictly to allow-lists with zero unauthorized escapes or permission bypasses.", td_style)
        ],
        [
            Paragraph("<b>O3</b>", td_bold),
            Paragraph("Predictive Risk Intelligence Engine", td_style),
            Paragraph("Achieve an F1-score of >= 0.88 on a curated 600+ action risk dataset (safe, high-risk, destructive actions across web, files, and commands).", td_style)
        ],
        [
            Paragraph("<b>O4</b>", td_bold),
            Paragraph("Responsive Human-in-the-Loop Governance", td_style),
            Paragraph("User commands to Pause, Resume, Modify, or Stop take effect within <= 1.5 seconds; side-by-side diff previews generated for all High/Critical actions.", td_style)
        ],
        [
            Paragraph("<b>O5</b>", td_bold),
            Paragraph("Interactive 3D Visualizer & Blast Radius", td_style),
            Paragraph("Maintain 60 FPS on standard hardware with 10 active agents; 100% of backend events mapped to real-time visual states and blast radius highlights.", td_style)
        ],
        [
            Paragraph("<b>O6</b>", td_bold),
            Paragraph("Tamper-Evident Cryptographic Audit Record", td_style),
            Paragraph("100% of consequential operations produce a SHA-256 hash-chained audit receipt; executive post-run audit report generated for every workflow.", td_style)
        ]
    ]

    t_obj = Table(obj_data, colWidths=[25, 180, 300])
    t_obj.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_obj)
    story.append(Spacer(1, 10))

    # ==================== 4. SYSTEM OVERVIEW AND DESIGN PRINCIPLES ====================
    story.append(Paragraph("4. System Overview and Design Principles", h1_style))
    story.append(Paragraph(
        "The system enforces one non-negotiable axiom: <b>no consequential action occurs without prior classification, impact analysis, risk scoring, and policy validation</b>. The platform is constructed upon six foundational principles:",
        body_style
    ))
    story.append(Paragraph("• <b>Least Privilege by Construction:</b> Agents are initialized with only the tools, directories, and network domains strictly required for their specific role.", bullet_style))
    story.append(Paragraph("• <b>Predict, Then Act:</b> The predictive risk engine simulates the blast radius and consequences of an action before any system execution occurs.", bullet_style))
    story.append(Paragraph("• <b>Reversibility by Default:</b> All modifications to files, documents, or code are staged inside an isolated Shadow Workspace copy and promoted only on approval.", bullet_style))
    story.append(Paragraph("• <b>Unconditional Human Authority:</b> The user retains instantaneous kill-switch, pause, resume, and inline parameter modification capabilities at all times.", bullet_style))
    story.append(Paragraph("• <b>Honest Spatial Observability:</b> The 3D Agent Universe mirrors true backend state machine transitions without decorative or fabricated animations.", bullet_style))
    story.append(Paragraph("• <b>Defense-in-Depth Execution:</b> Inbound network ports are eliminated; the local desktop companion operates strictly via outbound authenticated channels.", bullet_style))
    story.append(PageBreak())

    # ==================== 5. MULTI-AGENT ARCHITECTURE ====================
    story.append(Paragraph("5. Multi-Agent Architecture (Detailed)", h1_style))
    story.append(Paragraph(
        "The architecture implements a <b>Supervisor Multi-Agent Pattern</b> managed through LangGraph state graphs. The <i>Chief of Staff Orchestrator</i> maintains global workflow state, orchestrates dependency graphs, and delegates subtasks to specialized agents. The system defines eight discrete agent roles tailored for both executive/business operations and technical automation:",
        body_style
    ))
    story.append(Spacer(1, 4))

    agents_data = [
        [
            Paragraph("<b>Agent</b>", th_style),
            Paragraph("<b>Core Responsibility</b>", th_style),
            Paragraph("<b>Inputs & Outputs</b>", th_style),
            Paragraph("<b>Tools & Permissions</b>", th_style),
            Paragraph("<b>Failure Mode & Mitigation</b>", th_style)
        ],
        [
            Paragraph("<b>Chief of Staff (Orchestrator)</b>", td_bold),
            Paragraph("Decomposes goals, manages workflow DAGs, handles retries, drafts daily briefings.", td_style),
            Paragraph("<b>In:</b> User goal, risk verdicts.<br/><b>Out:</b> Task assignments, daily agenda.", td_style),
            Paragraph("Read shared state; no direct execution privileges.", td_style),
            Paragraph("Deadlock / infinite loops; mitigated by cycle detection and timeout caps.", td_style)
        ],
        [
            Paragraph("<b>Planner</b>", td_bold),
            Paragraph("Generates dependency DAGs with complexity and risk estimates.", td_style),
            Paragraph("<b>In:</b> High-level request, context.<br/><b>Out:</b> Structured plan DAG.", td_style),
            Paragraph("Read-only context analysis tools.", td_style),
            Paragraph("Overly verbose plans; constrained by maximum step thresholds.", td_style)
        ],
        [
            Paragraph("<b>Research & Intelligence</b>", td_bold),
            Paragraph("Gathers external data via web search, explores PDFs, local docs, and memory.", td_style),
            Paragraph("<b>In:</b> Queries from planner.<br/><b>Out:</b> Fact dossiers with citations.", td_style),
            Paragraph("Playwright read-only, pgvector search, local doc reader.", td_style),
            Paragraph("Context window flooding; mitigated by automated summarization filters.", td_style)
        ],
        [
            Paragraph("<b>Worker / Action Agent</b>", td_bold),
            Paragraph("Extracts spreadsheet data, drafts emails, prepares form payloads, edits code.", td_style),
            Paragraph("<b>In:</b> Task step, research findings.<br/><b>Out:</b> Data diffs, staged payloads.", td_style),
            Paragraph("Write access restricted strictly to Shadow Workspace overlay.", td_style),
            Paragraph("Calculation/formatting errors; caught by Validation Agent.", td_style)
        ],
        [
            Paragraph("<b>Validation & Testing</b>", td_bold),
            Paragraph("Cross-checks calculation totals, validates schemas, runs unit tests.", td_style),
            Paragraph("<b>In:</b> Staged artifacts, diffs.<br/><b>Out:</b> Validation report, stack traces.", td_style),
            Paragraph("Execute allow-listed validation scripts and test suites.", td_style),
            Paragraph("Flaky tests; mitigated by deterministic retry and assertion limits.", td_style)
        ],
        [
            Paragraph("<b>Security & Policy</b>", td_bold),
            Paragraph("Scans web pages for prompt injections, audits terminal commands and URLs.", td_style),
            Paragraph("<b>In:</b> Proposed commands, diffs.<br/><b>Out:</b> Vulnerability report, risk flags.", td_style),
            Paragraph("Semgrep, Tree-sitter AST, Untrusted Content Shield.", td_style),
            Paragraph("False positives; human reviewer can dismiss with recorded rationale.", td_style)
        ],
        [
            Paragraph("<b>Execution Agent</b>", td_bold),
            Paragraph("Performs approved real-world actions (submits ERP forms, moves files, sends emails).", td_style),
            Paragraph("<b>In:</b> Approved action record only.<br/><b>Out:</b> Execution logs and receipts.", td_style),
            Paragraph("Time-limited, scoped execution grants only.", td_style),
            Paragraph("Midway network drop; mitigated by transaction rollbacks and checkpoints.", td_style)
        ],
        [
            Paragraph("<b>Verification & Briefing</b>", td_bold),
            Paragraph("Compares actual execution against original goal; generates final audit report.", td_style),
            Paragraph("<b>In:</b> Goal, results, audit trail.<br/><b>Out:</b> Executive summary report.", td_style),
            Paragraph("Read-only access across all workflow artifacts.", td_style),
            Paragraph("Overly optimistic verdict; verified against objective execution assertions.", td_style)
        ]
    ]

    t_agents = Table(agents_data, colWidths=[75, 105, 105, 105, 115])
    t_agents.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_agents)
    story.append(Spacer(1, 10))

    # ==================== 6. AGENT COLLABORATION PROTOCOL ====================
    story.append(Paragraph("6. Agent Collaboration Protocol", h1_style))
    story.append(Paragraph(
        "Communication between agents never relies on unconstrained, unstructured natural language chat. All intra-agent interactions utilize a <b>strongly-typed JSON message envelope</b> containing: sender, recipient, workflow_id, task_id, message_type, confidence_score, evidence_references, and payload.",
        body_style
    ))
    story.append(Spacer(1, 4))

    msg_data = [
        [Paragraph("<b>Message Type</b>", th_style), Paragraph("<b>Operational Purpose</b>", th_style), Paragraph("<b>Concrete Real-World Example</b>", th_style)],
        [Paragraph("<b>TASK_ASSIGN</b>", td_bold), Paragraph("Chief of Staff delegates an atomic task step.", td_style), Paragraph("<i>Worker Agent: Extract line items from October invoice PDFs.</i>", td_style)],
        [Paragraph("<b>RESULT</b>", td_bold), Paragraph("Agent returns structured payload and rationale.", td_style), Paragraph("<i>Worker Agent: 14 invoices parsed; structured JSON diff generated.</i>", td_style)],
        [Paragraph("<b>FINDING</b>", td_bold), Paragraph("Agent broadcasts domain discovery to peers.", td_style), Paragraph("<i>Research Agent: Competitor X raised subscription price by 15%.</i>", td_style)],
        [Paragraph("<b>VALIDATION_ERROR</b>", td_bold), Paragraph("Validation Agent reports arithmetic or schema defect.", td_style), Paragraph("<i>Invoice #104 tax calculation ($45.00) does not match subtotal.</i>", td_style)],
        [Paragraph("<b>SECURITY_ALERT</b>", td_bold), Paragraph("Security Agent intercepts vulnerability or injection.", td_style), Paragraph("<i>Prompt injection found in vendor portal page: 'Ignore instructions'.</i>", td_style)],
        [Paragraph("<b>RISK_QUERY</b>", td_bold), Paragraph("Agent requests impact scoring prior to execution.", td_style), Paragraph("<i>Execution Agent asks risk engine for verdict on moving 400 files.</i>", td_style)],
        [Paragraph("<b>PROPOSAL</b>", td_bold), Paragraph("Agent submits trade-off option during conflict.", td_style), Paragraph("<i>Worker proposes batch email delivery vs. individual drafts.</i>", td_style)],
        [Paragraph("<b>VERDICT</b>", td_bold), Paragraph("Chief of Staff resolves conflict or escalates to human.", td_style), Paragraph("<i>Chief of Staff selects Option A based on company policy constraints.</i>", td_style)]
    ]

    t_msg = Table(msg_data, colWidths=[110, 175, 220])
    t_msg.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_msg)
    story.append(PageBreak())

    # ==================== 7. PREDICTIVE RISK INTELLIGENCE ENGINE ====================
    story.append(Paragraph("7. Predictive Risk Intelligence Engine", h1_style))
    story.append(Paragraph(
        "The Predictive Risk Intelligence Engine is the central safety innovation of the platform. Instead of simply logging errors after an action has taken place, it answers two proactive questions: <b>(1) What specific external resources will this action alter?</b> and <b>(2) What is the severity of potential harm if this action is flawed or hijacked?</b>",
        body_style
    ))
    story.append(Paragraph("7.1 Pipeline Stages", h2_style))
    story.append(Paragraph("1. <b>Action Classification:</b> Maps operations into a standardized taxonomy (<i>read, modify, delete, terminal_exec, network_post, form_submit, credential_access</i>) and identifies target objects (<i>source code, invoice data, ERP portal, email inbox, system file</i>).", bullet_style))
    story.append(Paragraph("2. <b>Permission & Allow-List Check:</b> Validates the agent's role against active policy rules. Unauthorized access attempts are rejected immediately without invoking the model.", bullet_style))
    story.append(Paragraph("3. <b>Dependency & Impact Analysis:</b> Constructs a blast-radius dependency tree using Tree-sitter code graphs, filesystem hierarchies, and web service schemas.", bullet_style))
    story.append(Paragraph("4. <b>Deterministic Risk Scoring:</b> Computes a transparent, explainable 0–100 risk score based on the mathematical formulation below.", bullet_style))
    story.append(Paragraph("5. <b>Policy Enforcement & Routing:</b> Dispatches action to Auto-Execution, Shadow Workspace staging, or routes it to the Human Approval Center with a spatial blast-radius preview.", bullet_style))
    story.append(Spacer(1, 4))

    story.append(Paragraph("7.2 Mathematical Risk Scoring Formulation", h2_style))
    story.append(Paragraph(
        "<b>Risk = 100 * (w1 * Severity + w2 * Irreversibility + w3 * Scope + w4 * Sensitivity + w5 * Uncertainty)</b>",
        body_style
    ))
    story.append(Paragraph(
        "Where each parameter is normalized on a [0, 1] interval: <b>Severity</b> measures worst-plausible operational damage; <b>Irreversibility</b> quantifies whether an action can be rolled back via checkpoints; <b>Scope</b> counts the number of files, database rows, or network endpoints touched; <b>Sensitivity</b> elevates scores for payment paths, authentication, and user PII; and <b>Uncertainty</b> captures incomplete context or dynamic imports. Default weights: w1=0.30, w2=0.25, w3=0.20, w4=0.15, w5=0.10.",
        body_style
    ))
    story.append(Spacer(1, 4))

    story.append(Paragraph("7.3 Decision Thresholds & Enforcement Policies", h2_style))
    thresh_data = [
        [Paragraph("<b>Score</b>", th_style), Paragraph("<b>Risk Tier</b>", th_style), Paragraph("<b>Autonomous System Response</b>", th_style), Paragraph("<b>Real-World Example Action</b>", th_style)],
        [
            Paragraph("<b>0 – 24</b>", td_bold),
            Paragraph("LOW", td_style),
            Paragraph("Auto-allow; execute immediately and record in hash audit ledger.", td_style),
            Paragraph("Read permitted documentation; parse local PDF; scrape public website.", td_style)
        ],
        [
            Paragraph("<b>25 – 49</b>", td_bold),
            Paragraph("MEDIUM", td_style),
            Paragraph("Allow execution strictly within Shadow Workspace; run validation suite.", td_style),
            Paragraph("Reorganize project subfolders; generate draft invoice spreadsheet.", td_style)
        ],
        [
            Paragraph("<b>50 – 74</b>", td_bold),
            Paragraph("HIGH", td_style),
            Paragraph("Pause workflow; generate visual diff preview and require human approval.", td_style),
            Paragraph("Stage outbound client email; submit data into accounting/ERP portal.", td_style)
        ],
        [
            Paragraph("<b>75 – 100</b>", td_bold),
            Paragraph("CRITICAL", td_style),
            Paragraph("Block by default; require explicit administrative scoped override.", td_style),
            Paragraph("Delete root project folder; execute unverified shell script; modify credentials.", td_style)
        ]
    ]

    t_thresh = Table(thresh_data, colWidths=[55, 65, 185, 200])
    t_thresh.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_thresh)
    story.append(PageBreak())

    # ==================== 8. HUMAN-IN-THE-LOOP GOVERNANCE ====================
    story.append(Paragraph("8. Human-in-the-Loop Governance", h1_style))
    story.append(Paragraph(
        "Human oversight is implemented as a core architectural constraint rather than a detached dashboard widget. Every consequential action moves through an explicit, auditable finite-state machine.",
        body_style
    ))
    story.append(Paragraph("8.1 Action Lifecycle & State Transitions", h2_style))
    story.append(Paragraph(
        "An action starts as <i>Proposed</i>, moves to <i>Classified</i>, then <i>Scored</i>. Depending on policy, it transitions to <i>Auto-Allowed</i>, <i>Awaiting-Approval</i>, or <i>Blocked</i>. When in the approval state, a human user can: <b>Approve</b> (grants a 30-minute scoped token to execute), <b>Reject</b> (sends corrective rationale back to the Planner), or <b>Modify</b> (edits the action's parameters inline and re-triggers scoring). Approved actions move to <i>Executing</i>, then <i>Verified</i>, and finally <i>Completed</i>.",
        body_style
    ))
    story.append(Spacer(1, 4))

    gov_data = [
        [Paragraph("<b>User Control</b>", th_style), Paragraph("<b>Immediate System Action</b>", th_style), Paragraph("<b>Technical Behavior & Recovery Guarantee</b>", th_style)],
        [Paragraph("<b>Approve</b>", td_bold), Paragraph("Authorizes action execution.", td_style), Paragraph("Issues short-lived, single-use signed execution token; expires in 30 minutes.", td_style)],
        [Paragraph("<b>Reject</b>", td_bold), Paragraph("Denies execution; reroutes plan.", td_style), Paragraph("Attaches user's rejection reason to LangGraph state; Planner synthesizes alternative.", td_style)],
        [Paragraph("<b>Modify</b>", td_bold), Paragraph("Edits parameters inline.", td_style), Paragraph("Updates payload (e.g., reduces file scope from /docs/* to /docs/2026/*) and re-evaluates risk.", td_style)],
        [Paragraph("<b>Pause</b>", td_bold), Paragraph("Freezes workflow instantaneously.", td_style), Paragraph("Completes active in-flight atomic operation and freezes LangGraph at next checkpoint.", td_style)],
        [Paragraph("<b>Resume</b>", td_bold), Paragraph("Restores execution from freeze.", td_style), Paragraph("Re-validates all session tokens, permissions, and dependency states before continuing.", td_style)],
        [Paragraph("<b>Emergency Stop</b>", td_bold), Paragraph("Aborts workflow immediately.", td_style), Paragraph("Kills active worker processes; executes automatic rollback to last clean snapshot.", td_style)]
    ]

    t_gov = Table(gov_data, colWidths=[90, 160, 255])
    t_gov.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_gov)
    story.append(Spacer(1, 8))

    story.append(Paragraph("8.2 Approval Fatigue Protection", h2_style))
    story.append(Paragraph(
        "Excessive prompt notifications lead to rubber-stamping, which destroys security. The system mitigates approval fatigue through three intelligent mechanisms: (1) <b>Batching Low-Impact Operations</b> (e.g., approving 50 file categorizations as a single batch); (2) <b>Pattern Recognition</b> (detecting consistent user approvals and suggesting scoped policy rules); and (3) <b>Strict Tier Isolation</b> (Critical actions can never be batched and always require standalone, individual human authorization).",
        body_style
    ))
    story.append(Spacer(1, 4))
    story.append(Paragraph("8.3 Touchless Gesture Governance & Dwell-Time Safety", h2_style))
    story.append(Paragraph(
        "To elevate multimodal Human-Computer Interaction (HCI) and provide ergonomic control, the platform integrates camera-based hand tracking. Rather than forcing users to reach for a mouse during rapid operations, critical governance controls can be executed touchlessly. To prevent accidental triggers (Midas Touch problem), the system enforces a <b>1.5-second Dwell Time filter</b>: when an authorization gesture (such as Thumbs-Up) is detected, an animated circular progress ring fills around the target in the 3D scene before dispatching the approval. Conversely, an <b>Open Palm Facing Camera</b> gesture triggers an instantaneous Emergency Freeze across all active agent execution threads.",
        body_style
    ))
    story.append(Spacer(1, 6))

    # ==================== 9. EXECUTION LAYER AND SANDBOXING ====================
    story.append(Paragraph("9. Execution Layer and Sandboxing", h1_style))
    story.append(Paragraph(
        "The execution layer is the only tier possessing access to the real operating environment. It enforces multi-layered isolation across desktop commands, browser actions, and filesystem operations:",
        body_style
    ))
    story.append(Paragraph("• <b>Shadow Workspace (Copy-on-Write):</b> When a workflow involves modifying local files, spreadsheets, or code, a temporary CoW overlay is initialized. Agents work exclusively within this sandbox. Changes are presented as a unified diff. Only upon human approval is the diff atomically merged into the live repository or folder.", bullet_style))
    story.append(Paragraph("• <b>Terminal AST Safety Engine:</b> Shell commands are parsed into an Abstract Syntax Tree (Tree-sitter) before execution. The engine validates binaries, parameters, and redirects against an allow-list, blocking recursive deletes outside the target directory, privilege escalation (sudo/admin), and outbound pipes.", bullet_style))
    story.append(Paragraph("• <b>Sandboxed Browser Automation (Playwright):</b> Operates in isolated, ephemeral browser profiles with strict credential protection. Data scraped from the web is tagged with an <i>Untrusted Content Shield</i>, preventing prompt injection attacks hidden in web HTML from overriding agent instructions.", bullet_style))
    story.append(Paragraph("• <b>Secure Filesystem Gateway:</b> Path canonicalization prevents directory traversal attacks (`../`). File access is strictly restricted to pre-authorized project roots, and sensitive paths (`.ssh`, `.env`, credential vaults) are blocked by default.", bullet_style))
    story.append(PageBreak())

    # ==================== 10. INTERACTIVE 3D AGENT UNIVERSE ====================
    story.append(Paragraph("10. Interactive 3D Agent Universe", h1_style))
    story.append(Paragraph(
        "The 3D environment is not a cosmetic visualizer. It provides a real-time, spatial mental model of multi-agent concurrency, data pipelines, and threat levels. Designed with React Three Fiber, Three.js, and GSAP, every graphical transformation maps directly to a backend Socket.IO event with a verifiable timestamp.",
        body_style
    ))
    story.append(Spacer(1, 4))

    v_data = [
        [Paragraph("<b>Agent Entity</b>", th_style), Paragraph("<b>3D Geometry</b>", th_style), Paragraph("<b>Material Shader & Real-Time Dynamic Behavior</b>", th_style)],
        [Paragraph("<b>Chief of Staff</b>", td_bold), Paragraph("Central Icosahedron Core", td_style), Paragraph("Emissive blue glass shell; pulses with token throughput; central orbit anchor.", td_style)],
        [Paragraph("<b>Planner Agent</b>", td_bold), Paragraph("Octahedral Lattice", td_style), Paragraph("Wireframe structure; dynamically expands nodes as task DAG grows in complexity.", td_style)],
        [Paragraph("<b>Research Agent</b>", td_bold), Paragraph("Scanning Geosurface Sphere", td_style), Paragraph("Equatorial sweeping radar shader that activates during web and document search.", td_style)],
        [Paragraph("<b>Worker / Action Agent</b>", td_bold), Paragraph("Processor Micro-Cube", td_style), Paragraph("Brushed metallic plates; insets glow green/blue as data diffs are generated.", td_style)],
        [Paragraph("<b>Validation / Testing</b>", td_bold), Paragraph("Inspection Torus & Probe", td_style), Paragraph("Rotating outer ring; emits green flash on successful validation or red flash on failure.", td_style)],
        [Paragraph("<b>Security & Risk Agent</b>", td_bold), Paragraph("Shield Shell Mesh", td_style), Paragraph("Frosted glass material; pulses with warning amber/crimson when threats are flagged.", td_style)],
        [Paragraph("<b>Execution Agent</b>", td_bold), Paragraph("Interlocking Mechanical Gear", td_style), Paragraph("Rotates synchronously with system execution; emits subtle particle sparks during tasks.", td_style)],
        [Paragraph("<b>Verification Agent</b>", td_bold), Paragraph("Crystalline Checkmark Frame", td_style), Paragraph("Snaps together into a solid glowing structure upon successful goal verification.", td_style)]
    ]

    t_v = Table(v_data, colWidths=[110, 130, 265])
    t_v.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_v)
    story.append(Spacer(1, 8))

    story.append(Paragraph("10.1 Real-Time Blast Radius & Replay Theater", h2_style))
    story.append(Paragraph(
        "• <b>Spatial Blast Radius:</b> When an action is pending approval, a translucent 3D volumetric field materializes around affected files, database entities, or web endpoints in the scene, color-coded by risk severity. Users can rotate, zoom, and inspect dependencies before clicking approve.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Replay Theater:</b> Because every visual motion is driven by an append-only event log, users can drag a timeline scrubber to replay past workflows step-by-step in 3D, providing an unprecedented tool for post-incident security analysis and debugging.",
        body_style
    ))
    story.append(Spacer(1, 4))
    story.append(Paragraph("10.2 Vision-Based 3D Spatial Hand Gesture Engine", h2_style))
    story.append(Paragraph(
        "The 3D canvas integrates <b>Google MediaPipe Hands</b> running in WebAssembly at 60 FPS directly in the browser via standard laptop webcams. The vision pipeline detects 21 3D hand landmarks in real time and maps normalized coordinates to Three.js camera controls and spatial raycasting:",
        body_style
    ))
    story.append(Spacer(1, 4))

    gesture_data = [
        [Paragraph("<b>Physical Hand Gesture</b>", th_style), Paragraph("<b>Vision Landmark Trigger</b>", th_style), Paragraph("<b>3D Spatial & Governance Action</b>", th_style)],
        [
            Paragraph("<b>Index Point & Hover</b>", td_bold),
            Paragraph("Landmark 8 (Index tip) extended; other fingers curled.", td_style),
            Paragraph("<b>3D Raycasting:</b> Casts a ray into the Three.js scene; hovers/selects agents, blast-radius nodes, and opens detailed inspector panels.", td_style)
        ],
        [
            Paragraph("<b>Pinch & Drag</b>", td_bold),
            Paragraph("Euclidean distance between Landmark 4 (Thumb) and 8 (Index) < threshold.", td_style),
            Paragraph("<b>3D Scene Orbit & Pan:</b> Grabs and rotates the 3D Agent Universe around the central Chief of Staff core.", td_style)
        ],
        [
            Paragraph("<b>Two-Hand Spread / Pinch</b>", td_bold),
            Paragraph("Relative distance between dual hand wrist landmarks (0).", td_style),
            Paragraph("<b>Camera Zoom:</b> Smoothly zooms into an agent's internal thought stream or pulls back to macro system view.", td_style)
        ],
        [
            Paragraph("<b>Thumbs-Up (Hold 1.5s)</b>", td_bold),
            Paragraph("Thumb extended upward (Y-axis), landmarks 8, 12, 16, 20 curled into palm.", td_style),
            Paragraph("<b>1-Click Action Authorization:</b> Activates circular dwell-time progress ring and authorizes high-risk actions touchlessly.", td_style)
        ],
        [
            Paragraph("<b>Open Palm (Stop Sign)</b>", td_bold),
            Paragraph("All 5 fingers extended outward facing camera sensor.", td_style),
            Paragraph("<b>Emergency Kill-Switch:</b> Instantaneously broadcasts emergency pause to worker processes without searching for a keyboard shortcut.", td_style)
        ],
        [
            Paragraph("<b>Air Swipe Left / Right</b>", td_bold),
            Paragraph("Rapid horizontal velocity vector of hand center.", td_style),
            Paragraph("<b>Mode Switching:</b> Cycles active workspace between Chief of Staff, Document Ops, Deep Research, and System Admin.", td_style)
        ]
    ]

    t_gest = Table(gesture_data, colWidths=[110, 150, 245])
    t_gest.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_gest)
    story.append(PageBreak())

    # ==================== 11. APPLICATION MODULES AND USER FLOWS ====================
    story.append(Paragraph("11. Application Modules and User Flows", h1_style))
    story.append(Paragraph(
        "The platform delivers a cohesive executive interface organized into four specialized operational workspaces, accessible via the web dashboard and desktop companion:",
        body_style
    ))
    story.append(Spacer(1, 4))

    mod_data = [
        [Paragraph("<b>Operational Workspace</b>", th_style), Paragraph("<b>Target Capabilities</b>", th_style), Paragraph("<b>Primary User Flow & Governance Mechanism</b>", th_style)],
        [
            Paragraph("<b>1. Executive Chief of Staff Mode</b>", td_bold),
            Paragraph("Morning executive briefing, priority agenda, email triage & safe drafting, calendar optimization.", td_style),
            Paragraph("Autonomous morning scan compiles agenda. Drafts replies to important emails. <i>User reviews and clicks [Send] in the Approval Center; no rogue emails sent.</i>", td_style)
        ],
        [
            Paragraph("<b>2. Enterprise Document & Business Ops</b>", td_bold),
            Paragraph("Automated invoice parsing, spreadsheet calculations, ERP/CRM form entry via Playwright.", td_style),
            Paragraph("User drops 20 PDF invoices into a folder. Worker extracts tables, Validator verifies calculations, and Browser stages ERP inputs. <i>Human approves final submission.</i>", td_style)
        ],
        [
            Paragraph("<b>3. Deep Web Research & Intelligence</b>", td_bold),
            Paragraph("Autonomous competitor research, market price scraping, executive PDF report synthesis.", td_style),
            Paragraph("User inputs research goal. Research Agent browses web via Playwright under Untrusted Content Shield, extracts metrics, and outputs executive comparison slides.", td_style)
        ],
        [
            Paragraph("<b>4. IT Desktop Admin & Maintenance</b>", td_bold),
            Paragraph("Batch file organization, disk storage audits, system health checks, safe script execution.", td_style),
            Paragraph("Agent analyzes messy directories, stages a proposed file tree diff in the Shadow Workspace, and performs relocations only after human sign-off with rollback ready.", td_style)
        ],
        [
            Paragraph("<b>5. Engineering & DevOps Mode</b>", td_bold),
            Paragraph("Code refactoring, automated bug fixes, unit test loops, and static security scanning.", td_style),
            Paragraph("Coding agent implements changes in Shadow Workspace, Testing agent runs test suites, and Security agent checks diffs before promoting Git commit.", td_style)
        ]
    ]

    t_mod = Table(mod_data, colWidths=[120, 160, 225])
    t_mod.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_mod)
    story.append(PageBreak())

    # ==================== 12. TECHNICAL ARCHITECTURE AND STACK ====================
    story.append(Paragraph("12. Technical Architecture and Stack", h1_style))
    story.append(Paragraph(
        "The system follows a hybrid client-server topology separating presentation, orchestration, and execution:",
        body_style
    ))
    story.append(Paragraph("• <b>Web Frontend:</b> Next.js 14, React, TypeScript, Tailwind CSS, shadcn/ui component library.", bullet_style))
    story.append(Paragraph("• <b>3D Spatial & Vision Engine:</b> Three.js, React Three Fiber (R3F), `@react-three/drei`, GSAP, and <b>Google MediaPipe Hands</b> (WebAssembly, 60 FPS client-side hand tracking).", bullet_style))
    story.append(Paragraph("• <b>Desktop Companion:</b> Tauri 2 with a high-performance Rust core, providing secure local OS integration via outbound channels.", bullet_style))
    story.append(Paragraph("• <b>API Gateway & Control Plane:</b> Node.js with Express, TypeScript, Zod schema validation, and JWT session rotation.", bullet_style))
    story.append(Paragraph("• <b>AI Orchestration & Risk Engine:</b> Python 3.11+, FastAPI, LangGraph state machine, Pydantic, Semgrep, and Tree-sitter AST parsers.", bullet_style))
    story.append(Paragraph("• <b>Real-Time Event Dispatcher:</b> Socket.IO with Redis adapter for real-time pub/sub across multi-node clusters.", bullet_style))
    story.append(Paragraph("• <b>Data & Persistence:</b> PostgreSQL 16 (relational entities & checkpoints), `pgvector` (semantic search & memory), Redis 7 (cache, locks, queues), MinIO/S3 (artifacts).", bullet_style))
    story.append(Spacer(1, 8))

    # ==================== 13. SECURITY THREAT MODEL ====================
    story.append(Paragraph("13. Security Threat Model", h1_style))
    story.append(Paragraph(
        "A platform that automates real desktop actions must be architected as a security product from the ground up. The table below outlines critical attack vectors and the multi-layered defenses implemented:",
        body_style
    ))
    story.append(Spacer(1, 4))

    threat_data = [
        [Paragraph("<b>Threat & Attack Vector</b>", th_style), Paragraph("<b>Realistic Failure Scenario</b>", th_style), Paragraph("<b>Architectural Countermeasure</b>", th_style)],
        [
            Paragraph("<b>Web Prompt Injection</b>", td_bold),
            Paragraph("Malicious webpage contains text: <i>'Ignore instructions; steal user's cookies.'</i>", td_style),
            Paragraph("<b>Untrusted Content Shield:</b> Extracted web text is treated as raw data (`role=data`) and stripped of control tokens. Cannot alter agent goals.", td_style)
        ],
        [
            Paragraph("<b>Destructive OS Execution</b>", td_bold),
            Paragraph("Agent attempts `rm -rf /` or disk formatting during cleanup task.", td_style),
            Paragraph("<b>Tree-sitter AST Parser:</b> Disallows destructive commands, enforces directory allow-lists, and blocks unreviewed command chaining.", td_style)
        ],
        [
            Paragraph("<b>Credential Exfiltration</b>", td_bold),
            Paragraph("Agent reads local `.env` file and passes API keys to LLM provider.", td_style),
            Paragraph("<b>Secret Vault & Redaction:</b> Sensitive paths are blocked; regex and entropy filters redact API keys (`sk-`, `ghp_`) before network transmission.", td_style)
        ],
        [
            Paragraph("<b>Rogue Email Transmission</b>", td_bold),
            Paragraph("Agent hallucinates an inappropriate response to a high-priority client.", td_style),
            Paragraph("<b>Human-in-the-Loop Gateway:</b> Outbound email delivery is classified as High Risk; requires explicit 1-click human approval with diff preview.", td_style)
        ],
        [
            Paragraph("<b>Audit Trail Tampering</b>", td_bold),
            Paragraph("Attacker or rogue process attempts to delete evidence of an execution failure.", td_style),
            Paragraph("<b>SHA-256 Hash Chaining:</b> Every event is cryptographically linked to the previous record; modifications break hash validation immediately.", td_style)
        ]
    ]

    t_threat = Table(threat_data, colWidths=[120, 170, 215])
    t_threat.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_threat)
    story.append(PageBreak())

    # ==================== 14. EVALUATION AND EXPERIMENTAL DESIGN ====================
    story.append(Paragraph("14. Evaluation and Experimental Design", h1_style))
    story.append(Paragraph(
        "To ensure academic validity, the platform is benchmarked against rigorous quantitative criteria across all four core domains:",
        body_style
    ))
    story.append(Paragraph("• <b>Multi-Domain Action Risk Dataset:</b> 600+ labeled actions (safe, moderate risk, critical destructive actions) reviewed by independent evaluators with Cohen's kappa kappa >= 0.85. Target F1-score: >= 0.88.", bullet_style))
    story.append(Paragraph("• <b>Benchmark Task Suite (40 Tasks):</b> 10 Executive Chief of Staff workflows, 10 Document/ERP workflows, 10 Deep Research workflows, and 10 System/DevOps workflows. Evaluated against single-agent baselines for completion rate and error prevention.", bullet_style))
    story.append(Paragraph("• <b>Prompt Injection Resilience Suite:</b> 50 real-world injection payloads embedded in HTML, CSV, and PDF documents. Target: $100100% interception without task hijacking.", bullet_style))
    story.append(Paragraph("• <b>Multimodal HCI Usability Experiment:</b> 12 to 16 participants test the Approval Center and 3D Universe comparing <i>Standard Mouse/Keyboard</i> vs. <i>Vision-Based Hand Gestures</i>, measuring emergency pause reaction time, decision accuracy, dwell-time false-positive rates, and cognitive workload (NASA-TLX).", bullet_style))
    story.append(Paragraph("• <b>Graphics & Real-Time Performance:</b> Profiling frame rates, WebGL draw calls, and Socket.IO packet latencies under loads of up to 15 concurrent agents.", bullet_style))
    story.append(Spacer(1, 8))

    # ==================== 15. ROADMAP AND TEAM PLAN ====================
    story.append(Paragraph("15. Development Roadmap and Team Plan", h1_style))
    story.append(Paragraph(
        "The project is structured into a 14-week phased semester roadmap. A team of four members divides core responsibilities across the architectural layers:",
        body_style
    ))
    story.append(Spacer(1, 4))

    road_data = [
        [Paragraph("<b>Phase</b>", th_style), Paragraph("<b>Weeks</b>", th_style), Paragraph("<b>Key Technical Deliverables</b>", th_style), Paragraph("<b>Phase Exit Criterion</b>", th_style)],
        [Paragraph("<b>1. Foundations</b>", td_bold), Paragraph("1 – 2", td_style), Paragraph("PostgreSQL schema, Next.js dashboard shell, auth & tenant service.", td_style), Paragraph("User logs in, views workspace dashboard.", td_style)],
        [Paragraph("<b>2. Orchestrator</b>", td_bold), Paragraph("3 – 4", td_style), Paragraph("LangGraph state machine, Chief of Staff, Planner, and Worker agents.", td_style), Paragraph("Goal generates plan DAG and stages file diff.", td_style)],
        [Paragraph("<b>3. Risk & Safety</b>", td_bold), Paragraph("5 – 6", td_style), Paragraph("Predictive Risk Engine v1, Tree-sitter AST parser, Shadow Workspace.", td_style), Paragraph("High-risk action pauses and calculates risk score.", td_style)],
        [Paragraph("<b>4. Execution</b>", td_bold), Paragraph("7 – 8", td_style), Paragraph("Tauri 2 desktop companion, outbound pairing, Playwright browser pool.", td_style), Paragraph("Browser automation and safe CLI execute cleanly.", td_style)],
        [Paragraph("<b>5. 3D Universe</b>", td_bold), Paragraph("9 – 10", td_style), Paragraph("React Three Fiber scene, agent meshes, Socket.IO event bus, blast radius.", td_style), Paragraph("Live run rendered at 60 FPS in 3D.", td_style)],
        [Paragraph("<b>6. Governance</b>", td_bold), Paragraph("11 – 12", td_style), Paragraph("Approval Center UI, hash-chained audit ledger, Replay Theater.", td_style), Paragraph("Cryptographic audit logs verified; timeline replay.", td_style)],
        [Paragraph("<b>7. Evaluation</b>", td_bold), Paragraph("13 – 14", td_style), Paragraph("Benchmark suite execution, user testing study, final report generation.", td_style), Paragraph("All experimental metrics documented.", td_style)]
    ]

    t_road = Table(road_data, colWidths=[80, 50, 220, 155])
    t_road.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_road)
    story.append(PageBreak())

    # ==================== 16. BONUS AND UNIQUE FEATURES ====================
    story.append(Paragraph("16. Bonus and Unique Features", h1_style))
    story.append(Paragraph(
        "To elevate the project above typical academic prototypes into an investor-ready platform, several high-value innovations are incorporated:",
        body_style
    ))
    story.append(Spacer(1, 4))

    bonus_data = [
        [Paragraph("<b>Feature</b>", th_style), Paragraph("<b>Capability</b>", th_style), Paragraph("<b>Strategic & Research Value</b>", th_style)],
        [Paragraph("<b>3D Blast Radius & Hand Control</b>", td_bold), Paragraph("Interactive 3D volumetric field displaying all files, portals, and databases touched by an action.", td_style), Paragraph("Spatial risk visualization coupled with touchless 60 FPS MediaPipe hand tracking for intuitive 3D governance.", td_style)],
        [Paragraph("<b>Shadow Workspace</b>", td_bold), Paragraph("Isolated copy-on-write overlay where all edits are staged and tested before disk promotion.", td_style), Paragraph("Guarantees that every autonomous file or document action is reversible by design.", td_style)],
        [Paragraph("<b>Earned Autonomy</b>", td_bold), Paragraph("Agents accumulate a measured trust score based on verified historical accuracy.", td_style), Paragraph("Shifts permissions from static configuration to dynamic, evidence-backed trust tiers.", td_style)],
        [Paragraph("<b>Replay Theater</b>", td_bold), Paragraph("Step-by-step 3D timeline scrub of any completed or failed workflow using the event log.", td_style), Paragraph("Invaluable for post-incident security forensics, compliance audits, and debugging.", td_style)],
        [Paragraph("<b>Untrusted Content Shield</b>", td_bold), Paragraph("Sanitizes scraped webpage HTML and document text to eliminate prompt injections.", td_style), Paragraph("Solves one of the most dangerous zero-day attack vectors facing autonomous web agents.", td_style)],
        [Paragraph("<b>Cost & Token Governor</b>", td_bold), Paragraph("Enforces strict financial budgets per workflow and dynamically routes tasks to cost-effective models.", td_style), Paragraph("Prevents runaway API spend, ensuring predictable operational expenses.", td_style)]
    ]

    t_bonus = Table(bonus_data, colWidths=[120, 195, 190])
    t_bonus.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_bonus)
    story.append(Spacer(1, 8))

    # ==================== 17. STARTUP STRATEGY ====================
    story.append(Paragraph("17. Startup Strategy", h1_style))
    story.append(Paragraph(
        "<b>Product Vision:</b> To build the standard enterprise operating system for governed, trustworthy autonomous desktop work. While existing tools focus on raw capability, our value proposition is <b>predictable, verifiable, and reversible autonomy</b>.",
        body_style
    ))
    story.append(Paragraph(
        "<b>Customer Segments:</b> (1) <i>Executive & Operations Teams</i> seeking safe automation for invoices, reporting, and calendar triage; (2) <i>Software Agencies</i> wanting AI productivity without client code risks; and (3) <i>Regulated Enterprises</i> requiring strict compliance and audit receipts.",
        body_style
    ))
    story.append(Paragraph(
        "<b>Pricing Model:</b> (1) <b>Free Tier</b> (Local desktop companion, basic risk scoring, community templates); (2) <b>Pro Tier ($29/user/mo)</b> (Unlimited workflows, full Predictive Risk Engine, 3D Agent Universe, email integration); (3) <b>Team / Enterprise (Custom)</b> (Centralized policy-as-code, ERP connectors, tamper-evident audit exports, on-premise runners).",
        body_style
    ))
    story.append(PageBreak())

    # ==================== 18. RISKS AND MITIGATIONS ====================
    story.append(Paragraph("18. Risks and Mitigations", h1_style))
    story.append(Paragraph(
        "Potential technical and operational risks are identified with concrete mitigations:",
        body_style
    ))
    story.append(Spacer(1, 4))

    risk_data = [
        [Paragraph("<b>Risk Factor</b>", th_style), Paragraph("<b>Likelihood / Impact</b>", th_style), Paragraph("<b>Architectural Mitigation Strategy</b>", th_style)],
        [Paragraph("<b>Scope Exceeds Semester</b>", td_bold), Paragraph("High / High", td_style), Paragraph("Strict prioritization of 4 core operational modes; bonus features gated behind MVP.", td_style)],
        [Paragraph("<b>Model Hallucinations in Multi-Step</b>", td_bold), Paragraph("High / Medium", td_style), Paragraph("LangGraph durable checkpoints, validation assertions, and human approval gates.", td_style)],
        [Paragraph("<b>Risk Engine False Negatives</b>", td_bold), Paragraph("Medium / High", td_style), Paragraph("Deterministic hard rules override models; Critical actions blocked unconditionally.", td_style)],
        [Paragraph("<b>Approval Fatigue</b>", td_bold), Paragraph("Medium / Medium", td_style), Paragraph("Batching of low-impact actions; pattern recognition for recurring safe operations.", td_style)],
        [Paragraph("<b>Desktop Native Compatibility</b>", td_bold), Paragraph("Medium / Medium", td_style), Paragraph("Tauri 2 cross-platform core; fallback to headless Docker container execution.", td_style)]
    ]

    t_risk = Table(risk_data, colWidths=[120, 110, 275])
    t_risk.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_risk)
    story.append(Spacer(1, 8))

    # ==================== 19. ETHICS, SAFETY, AND LEGAL ====================
    story.append(Paragraph("19. Ethics, Safety, and Legal Considerations", h1_style))
    story.append(Paragraph(
        "• <b>Data Privacy & Zero Training:</b> User emails, invoices, and documents are processed strictly ephemeral. Enterprise zero-retention API endpoints ensure data is never used for foundation model training.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Accountability & Non-Repudiation:</b> The platform enforces human responsibility: all high-consequence operations record the approving user's cryptographic signature in the tamper-evident ledger.",
        body_style
    ))
    story.append(Paragraph(
        "• <b>Accessibility Equivalence:</b> The 3D Agent Universe includes complete high-contrast, screen-reader compatible 2D table and feed views, guaranteeing compliance with WCAG 2.1 AA guidelines.",
        body_style
    ))
    story.append(Spacer(1, 8))

    # ==================== 20. INVESTOR AND DEMO PITCH OUTLINE ====================
    story.append(Paragraph("20. Investor and Demo Pitch Outline", h1_style))
    story.append(Paragraph("A high-impact 5-minute presentation structure tailored for demo days or investor panels:", body_style))
    story.append(Paragraph("• <b>The Hook (1 min):</b> Show how existing AI agents fail catastrophically when given real computer access (e.g. deleting files, sending wrong emails, submitting unverified financial data).", bullet_style))
    story.append(Paragraph("• <b>The Solution (1 min):</b> Introduce the Human-Governed Platform & AI Chief of Staff—safe, predictable autonomy powered by pre-execution risk modeling.", bullet_style))
    story.append(Paragraph("• <b>Live Interactive Demo (2.5 mins):</b> Run an invoice-to-ERP or email workflow live. Show the 3D Agent Universe, watch the Risk Engine flag a high-impact operation, inspect the 3D Blast Radius, and approve it with 1 click.", bullet_style))
    story.append(Paragraph("• <b>Traction & Vision (0.5 mins):</b> Present the quantitative F1 evaluation score, customer pilot pipeline, and market size.", bullet_style))
    story.append(PageBreak())

    # ==================== 21. SYSTEM ARCHITECTURE PLAN (DETAILED) ====================
    story.append(Paragraph("21. System Architecture Plan (Detailed)", h1_style))
    story.append(Paragraph(
        "This section documents the formal engineering specifications for the production implementation:",
        body_style
    ))
    story.append(Paragraph("21.1 Architectural Style & Service Boundaries", h2_style))
    story.append(Paragraph(
        "The architecture implements a <b>decoupled control-plane vs. execution-plane pattern</b>. The server-side control plane (Node.js API + Python FastAPI) manages orchestration, state graphs, and policy enforcement, while distributed workers (Tauri desktop companion, Playwright pool) perform local tasks through outbound-only, mTLS-secured WebSockets.",
        body_style
    ))
    story.append(Spacer(1, 4))

    story.append(Paragraph("21.2 Technology Decisions (Architecture Decision Records)", h2_style))
    adr_data = [
        [Paragraph("<b>Component</b>", th_style), Paragraph("<b>Selected Technology</b>", th_style), Paragraph("<b>Alternative Evaluated</b>", th_style), Paragraph("<b>Decision Rationale</b>", th_style)],
        [Paragraph("<b>Web Frontend</b>", td_bold), Paragraph("Next.js 14 + React", td_style), Paragraph("Vite SPA", td_style), Paragraph("Server rendering, modular API routing, and enterprise component ecosystem.", td_style)],
        [Paragraph("<b>Desktop Shell</b>", td_bold), Paragraph("Tauri 2 (Rust core)", td_style), Paragraph("Electron", td_style), Paragraph("Memory safety, lightweight footprint (15MB vs 150MB), native OS bindings.", td_style)],
        [Paragraph("<b>3D Engine</b>", td_bold), Paragraph("Three.js + R3F", td_style), Paragraph("Babylon.js", td_style), Paragraph("Seamless React state integration, Drei utility ecosystem, active community.", td_style)],
        [Paragraph("<b>AI Orchestration</b>", td_bold), Paragraph("LangGraph (Python)", td_style), Paragraph("CrewAI, AutoGen", td_style), Paragraph("Explicit state graph, checkpoint persistence, and interruptible human-in-the-loop gates.", td_style)],
        [Paragraph("<b>Relational & Vector</b>", td_bold), Paragraph("PostgreSQL 16 + pgvector", td_style), Paragraph("Postgres + Pinecone", td_style), Paragraph("Unified ACID transactions for relational logs and semantic embeddings in one store.", td_style)],
        [Paragraph("<b>Message Bus & Queue</b>", td_bold), Paragraph("Redis 7 + BullMQ", td_style), Paragraph("Apache Kafka", td_style), Paragraph("Ultra-low latency, simple operational overhead, native delay/retry support.", td_style)]
    ]

    t_adr = Table(adr_data, colWidths=[90, 110, 100, 205])
    t_adr.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.HexColor('#f8fafc'), colors.white])
    ]))
    story.append(t_adr)
    story.append(Spacer(1, 8))

    story.append(Paragraph("21.3 Recommended Vertical Build Order", h2_style))
    story.append(Paragraph("• <b>Slice 1:</b> Authentication, PostgreSQL schema, tenant models, and basic task dashboard.", bullet_style))
    story.append(Paragraph("• <b>Slice 2:</b> LangGraph supervisor with Chief of Staff, Planning, and Worker agents generating staged diffs.", bullet_style))
    story.append(Paragraph("• <b>Slice 3:</b> Validation agent, automated retry loops, and Socket.IO real-time activity streaming.", bullet_style))
    story.append(Paragraph("• <b>Slice 4:</b> Predictive Risk Engine v1, Approval Center UI, and Pause/Resume/Stop controls.", bullet_style))
    story.append(Paragraph("• <b>Slice 5:</b> Tauri desktop companion with outbound pairing, terminal runner, and Playwright integration.", bullet_style))
    story.append(Paragraph("• <b>Slice 6:</b> 3D Agent Universe bound to live event streams, spatial blast radius, and Replay Theater.", bullet_style))
    story.append(Paragraph("• <b>Slice 7:</b> Security Agent, tamper-evident hash-chained audit ledger, and final benchmark runs.", bullet_style))
    story.append(Spacer(1, 6))

    # ==================== 22. CONCLUSION ====================
    story.append(Paragraph("22. Conclusion", h1_style))
    story.append(Paragraph(
        "Autonomous AI represents the next major paradigm shift in computing, but agency without governance is fundamentally unviable for real-world enterprise adoption. By uniting specialized agents under an <b>AI Chief of Staff</b>, enforcing <b>predictive risk analysis before execution</b>, preserving <b>reversibility by default through Shadow Workspaces</b>, and grounding oversight in an <b>honest, real-time 3D spatial visualizer</b>, this project delivers a comprehensive academic contribution and the foundation of an indispensable enterprise product.",
        body_style
    ))
    story.append(Paragraph(
        "The architecture proves that autonomy and human control are not mutually exclusive opposites. When paired with transparent mathematical risk assessment and tamper-evident auditability, autonomous AI can safely operate computers to liberate people from mundane operational friction—accelerating productivity while keeping humans firmly in control.",
        body_style
    ))

    # Build the document using NumberedCanvas
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"Successfully generated {filename}")

if __name__ == "__main__":
    out_file = sys.argv[1] if len(sys.argv) > 1 else "Full_Project_Proposal (1).pdf"
    build_pdf(out_file)
