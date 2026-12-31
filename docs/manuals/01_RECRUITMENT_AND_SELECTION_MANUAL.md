# Enterprise HRMS — Standard Operating Procedure Manual
# Module 01: Recruitment & Talent Acquisition

**Document Version:** 1.0  
**Effective Date:** Fiscal Year 2026–2027  
**Module Code:** `REC-SOP-01`  
**Target Audience:** HR Executives, Recruitment Officers, Department Heads, Interview Panellists, Approving Authorities  

---

## 1. Executive Summary & Purpose

The **Recruitment & Talent Acquisition Module** governs the complete hiring lifecycle across all company manufacturing plants, regional offices, and head office divisions. It guarantees that all hiring is:
1. **Budget-Validated:** Backed by approved headcount and financial authorization.
2. **Merit-Driven & Transparent:** Evaluated through standardized scorecards, structured interviews, and objective assessments.
3. **Audit-Compliant:** Tracked with full documentary history from requisition to formal offer and pre-employment clearance.
4. **Seamlessly Integrated:** Ready to transfer vetted candidate data directly into the Onboarding pipeline with zero duplicate data entry.

---

## 2. Role-Based Access & Key Stakeholders

| Role | Responsibilities | Key Menus Accessed |
| :--- | :--- | :--- |
| **HOD / Initiating Manager** | Submits Manpower Requisitions, defines requirements, participates in technical interview panels. | `Recruitment > Requisitions`, `Recruitment > Interviews` |
| **HR Officer / Recruiter** | Screens applications, schedules interviews, logs assessment marks, generates comparative shortlists, drafts offers. | All Recruitment Sub-menus |
| **Department Head / Reviewer** | Reviews technical competencies, submits interview scoring feedback, recommends candidate for hire. | `Recruitment > Interviews`, `Recruitment > Shortlist & Compare` |
| **GM / Managing Director** | Approves Requisitions (MRF), gives final hiring authorization for management positions and salary offers. | `Recruitment > Requisitions`, `Recruitment > Selection Approval` |
| **HR Compliance Officer** | Manages pre-employment checks: CNIC, education verification, previous employer reference, and medical clearance. | `Recruitment > Pre-Employment & Onboard`, `Recruitment > Medical Clearance` |

---

## 3. End-to-End Recruitment Workflow (Step-by-Step)

```mermaid
flowchart TD
    A["Step 1: Manpower Requisition (MRF)"] --> B{"Budget & Approval Check"}
    B -- "Approved" --> C["Step 2: Vacancy Creation & Job Description"]
    B -- "Rejected" --> A
    C --> D["Step 3: Job Advertisement & Sourcing"]
    D --> E["Step 4: Candidate Registration & Applications"]
    E --> F["Step 5: HR Screening & Filtering"]
    F --> G["Step 6: Interview Scheduling & Panelling"]
    G --> H["Step 7: Candidate Assessments & Tests"]
    H --> I["Step 8: Comparative Shortlisting"]
    I --> J["Step 9: Selection Approval"]
    J --> K["Step 10: Offer Letter Generation & Acceptance"]
    K --> L["Step 11: Pre-Employment Verification & Medical"]
    L --> M["Step 12: Handover to Onboarding Pipeline"]
```

---

## 4. Stepwise Operation & Menu Navigation Guide

### Step 1: Raising a Manpower Requisition (MRF)
- **Menu Location:** `Sidebar > Recruitment > Requisitions`
- **Action Button:** Click **`+ Create Requisition`** at the top right.
- **Form Name:** *New Manpower Requisition Form (MRF)*
- **Data to Enter:**
  - **Company & Plant/Location:** Select legal entity (e.g., *Continental Plastic Industries*) and physical plant.
  - **Department & Section:** e.g., *Production > Injection Moulding* or *Accounts > Payroll*.
  - **Position & Designation:** Select approved headcount position and job title.
  - **Grade & Employment Type:** Grade (e.g., *G-04*) and Type (*Permanent*, *Contractual*, *Trainee*, *Daily Wage*).
  - **Requisition Type:**
    - Choose **"New Position"** if expanding approved headcount.
    - Choose **"Replacement"** if filling an existing vacancy caused by resignation/transfer. If *Replacement*, select the outgoing employee from the dropdown.
  - **Number of Openings:** Headcount count required.
  - **Target Joining Date:** Realistic required-by date (must allow adequate notice period).
  - **Salary Budget / Range:** Minimum and Maximum gross monthly salary approved.
  - **Justification & Business Need:** Explicit operational justification (e.g., *New production line expansion*, *Increased shifts*).
- **Submitting:** Click **`Submit for Approval`**. Status changes from `DRAFT` to `PENDING_APPROVAL`.
- **Approval Workflow:**
  - Approver navigates to `Recruitment > Requisitions > Pending Tab`.
  - Review details and click **`Approve Requisition`** or **`Reject with Comments`**.

---

### Step 2: Creating a Job Vacancy & Job Description (JD)
- **Menu Location:** `Sidebar > Recruitment > Vacancies` & `Sidebar > Recruitment > Job Descriptions`
- **Action Button:** In *Requisitions*, click **`Convert to Vacancy`** on an approved requisition.
- **Form Name:** *Job Vacancy Setup*
- **Key Fields:**
  - Auto-linked Requisition ID (e.g., *MRF-2026-0012*).
  - Vacancy Title (e.g., *Senior Production Engineer*).
  - Headcount quota allocation.
  - Recruiter / Hiring Lead assigned.
- **Job Description Formulation (`Recruitment > Job Descriptions`):**
  - **Minimum Education:** (e.g., *B.E. Mechanical / Polymer Engineering*).
  - **Experience Bracket:** (e.g., *3 to 5 years in Plastics / Packaging Industry*).
  - **Key Responsibilities:** Bullet points defining daily outputs, machine operations, compliance duties.
  - **Critical Competencies:** Required technical and behavioral skills.

---

### Step 3: Advertising & Sourcing Channels
- **Menu Location:** `Sidebar > Recruitment > Job Ads & Sources`
- **Action Button:** Click **`+ Publish Job Ad`**.
- **Data to Enter:**
  - Select active vacancy.
  - Sourcing Channels: *Internal Job Posting (IJP)*, *LinkedIn*, *Rozee.pk*, *Newspaper*, *Referral Program*, or *Walk-in*.
  - Start Date, End Date, and Sourcing Budget/Cost.
  - Published Ad text with application instructions.

---

### Step 4: Candidate Registration & Funnel Tracking
- **Menu Location:** `Sidebar > Recruitment > Candidates` & `Sidebar > Recruitment > Applications & Funnel`
- **Action Button:** Click **`+ Add Candidate`** or link incoming CVs to active vacancies.
- **Data to Enter:**
  - Full Name, CNIC / National ID (13 digits), Mobile Phone, Email.
  - Current Company, Current Designation, Total Experience (Years).
  - Current Monthly Salary (PKR), Expected Monthly Salary (PKR), Notice Period (Days).
  - Current City and Residential Province.
  - Attach/Upload Candidate Resume / Portfolio.
- **System Behavior:** Candidate is registered and automatically assigned an application state in the visual recruitment funnel (`Applied`).

---

### Step 5: Initial HR Screening
- **Menu Location:** `Sidebar > Recruitment > Screening`
- **Action:** Open candidate profile and review preliminary eligibility against JD.
- **Form Name:** *Screening Evaluation Form*
- **Screening Parameters:**
  - Educational qualification match (`Yes` / `No`).
  - Relevant domain experience match (`Yes` / `No`).
  - Notice period acceptability (`Fits schedule` / `Too long`).
  - Salary expectation alignment (`Within budget` / `Exceeds bracket`).
- **Screening Decision:**
  - **`Pass to Interview`**: Advances candidate to interview pipeline.
  - **`Reject Candidate`**: Triggers automated rejection record with reason (*Under-qualified*, *Salary mismatch*, *Out of commute range*).
  - **`Keep in Talent Pool / On Hold`**: Retains CV for future matching positions.

---

### Step 6: Interview Scheduling & Panel Scorecards
- **Menu Location:** `Sidebar > Recruitment > Interviews & Panels`
- **Action Button:** Click **`+ Schedule Interview`**.
- **Form Name:** *Interview Scheduler & Panel Assignment*
- **Data to Enter:**
  - Select Candidate and Vacancy.
  - Interview Stage: *Round 1 (Initial HR)*, *Round 2 (Technical / Departmental)*, or *Round 3 (Final / Executive)*.
  - Date, Start Time, and Duration.
  - Venue: Conference Room, Plant Office, or Remote Meeting link.
  - Assigned Panellists (select user accounts of Department Manager, Plant Head, HR).
- **Conducting the Interview (Digital Scorecard):**
  - Panellists open the candidate’s scorecard in `Interviews`.
  - Rate candidate from 1 to 5 across standardized criteria:
    - *Technical / Job Knowledge (1 to 5)*
    - *Problem Solving & Analytical Ability (1 to 5)*
    - *Communication & Interpersonal Skills (1 to 5)*
    - *Safety & Operational Discipline (1 to 5)*
    - *Leadership & Teamwork (1 to 5)*
  - Recommendation dropdown: **`Recommend for Hire`**, **`Strong Hire`**, **`Re-Interview Required`**, or **`Reject`**.
  - Detailed qualitative comments and strengths/weaknesses.

---

### Step 7: Technical & Aptitude Assessments (If Applicable)
- **Menu Location:** `Sidebar > Recruitment > Tests & Assessments`
- **Action Button:** Click **`Record Test Results`**.
- **Data to Enter:**
  - Select Test Type: *Technical Written Test*, *Machine Practical Skill Test*, *Accounting/Excel Test*, or *Safety SOP Test*.
  - Maximum Marks, Passing Cut-off, and Marks Obtained.
  - Attach answer sheet / evaluation notes.
  - System automatically calculates percentage and records `PASS` or `FAIL`.

---

### Step 8: Comparative Shortlisting & Final Ranking
- **Menu Location:** `Sidebar > Recruitment > Shortlist & Compare`
- **Form:** *Vacancy Candidate Comparison Matrix*
- **Functionality:**
  - Displays side-by-side comparison of all evaluated candidates for the vacancy:
    - Interview Scores across rounds.
    - Assessment test marks.
    - Current vs Expected compensation.
    - Notice period days.
  - HR and Department Head collaborate to select the top candidate(s) for formal approval.

---

### Step 9: Selection Approval
- **Menu Location:** `Sidebar > Recruitment > Selection Approval`
- **Action Button:** Click **`Submit for Final Selection Approval`**.
- **Sign-off:** Approving Authority (Plant GM / HR Director / Managing Director) reviews candidate comparative pack and clicks **`Approve Candidate for Employment`**.

---

### Step 10: Offer Letter Generation & Issuance
- **Menu Location:** `Sidebar > Recruitment > Offer Letters`
- **Action Button:** Click **`+ Generate Offer Letter`**.
- **Form Name:** *Formal Employment Offer Form*
- **Compensation Breakdown:**
  - Basic Monthly Salary (PKR).
  - House Rent Allowance (HRA).
  - Utility Allowance.
  - Conveyance / Fuel Allowance.
  - Special / Medical Allowance.
  - Calculated Gross Monthly Salary.
  - Probation Duration (standard: 3 months).
  - Official Job Title, Grade, Plant Location, and Reporting Line Manager.
  - Expected Joining Date and Offer Acceptance Expiry Date.
- **Workflow:**
  - Click **`Issue Offer`** (generates printable PDF offer letter).
  - Once candidate signs: Update status to **`ACCEPTED`**.
  - If candidate declines: Update status to **`REJECTED_BY_CANDIDATE`** and document reason (*Counter-offered*, *Relocation issue*, etc.).

---

### Step 11: Pre-Employment Verification & Medical Clearance
- **Menu Location:** `Sidebar > Recruitment > Pre-Employment & Onboard` & `Recruitment > Medical Clearance`
- **Mandatory Clearances:**
  1. **CNIC Verification:** Original CNIC sighted and verified with NADRA records.
  2. **Educational Credentials:** Degrees and certificates verified against issuing institutions/HEC.
  3. **Previous Employment Reference Check:** Contact previous line manager or HR to verify dates, title, integrity, and reason for leaving.
  4. **Medical Fitness Clearance (`Medical Clearance` tab):**
     - Mandatory medical examination report logged (Blood tests, Chest X-ray, Vision test for factory machine operators).
     - Result logged: `FIT_FOR_DUTY`, `FIT_WITH_RESTRICTIONS`, or `UNFIT`.

---

### Step 12: Handover to Onboarding Pipeline
- **Menu Location:** `Sidebar > Recruitment > Pre-Employment & Onboard`
- **Action Button:** Click **`Initiate Onboarding`** on the cleared candidate.
- **System Outcome:**
  - Automatically transfers candidate personal details, accepted salary, approved designation, department, and plant location into the **Onboarding Module**.
  - A new tracking record is created in `Onboarding > Pending Joinings` with status `PENDING_JOINING`.

---

## 5. What to Do (DO's — Operational Best Practices)

> [!TIP]
> 1. **Always Verify Approved Headcount:** Before creating a requisition, check that the position exists in the approved organizational structure. If expanding headcount, ensure written GM authorization.
> 2. **Enforce Complete Requisition Justifications:** Never submit empty or vague justifications like *"Required immediately"*. Provide workload, shift expansion, or production volume figures.
> 3. **Input Accurate CNIC Numbers (13 Digits):** Always enter the exact 13-digit national identity number without hyphens or typos. This prevents duplicate candidate profiles in the database.
> 4. **Log Interview Scores Immediately:** Panellists must complete the digital scorecard within 24 hours of conducting an interview while impressions are fresh.
> 5. **Verify All Educational & Experience Claims:** For technical and managerial positions, always perform at least one documented past employer reference check before issuing the formal offer.
> 6. **Set Realistic Offer Expiry Dates:** Give candidates 3 to 5 business days to accept an offer. If an offer expires without acceptance, follow up before cancelling or extending.

---

## 6. What NOT to Do (DON'Ts — Critical Compliance Pitfalls)

> [!CAUTION]
> 1. **DO NOT Issue Verbal Offers Without System Record:** Never extend an informal or verbal compensation commitment to any candidate before an approved offer letter is created in the HRMS.
> 2. **DO NOT Bypass Requisition Approval:** Never create a vacancy or advertise a job without an approved Manpower Requisition (MRF) signed off by the Department Head and HR.
> 3. **DO NOT Allow Direct Employment Conversion Without Pre-Employment Clearance:** Never allow a candidate to report to a plant floor without verified CNIC and `FIT_FOR_DUTY` medical clearance.
> 4. **DO NOT Delete Candidate Applications:** Even if a candidate is rejected, do not delete their record. Mark them `REJECTED` with the exact disqualification reason. Historical data is required for talent re-engagement and audit compliance.
> 5. **DO NOT Offer Salaries Outside Approved Budget:** If a candidate demands a salary exceeding the approved requisition range, you must route a formal budget revision request through the system.
> 6. **DO NOT Schedule Panellists Without Confirming Calendar Availability:** Ensure designated panel members are available before sending scheduled interview invites to avoid candidate no-shows and poor employer branding.

---

## 7. Inter-Module Integration Points

| Originating Event in Recruitment | Destination Module | Resulting System Action |
| :--- | :--- | :--- |
| Candidate Cleared & "Initiate Onboarding" Clicked | **Onboarding Module** | Creates record in `Onboarding > Pending Joinings` with pre-filled candidate profile and agreed joining date. |
| Approved Requisition Converted | **Organization Foundation** | Reserves approved headcount slot in `Positions Master`. |
| Sourcing Advertising Costs Logged | **Finance / Cost Centres** | Accrues hiring expenses against the requesting Department Cost Centre. |
| Rejection with Talent Pool Tag | **Recruitment Archive** | Makes CV searchable for future vacancies matching the same skill tags. |

---
*End of Module 01 Manual: Recruitment & Talent Acquisition.*
