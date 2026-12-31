# Enterprise HRMS — Standard Operating Procedure Manual
# Module 03: Performance Management & Appraisal Engine

**Document Version:** 1.0  
**Effective Date:** Fiscal Year 2026–2027  
**Module Code:** `PERF-SOP-03`  
**Target Audience:** HR Leadership, Department Heads, Line Managers, Appraising Supervisors, Employees  

---

## 1. Executive Summary & Purpose

The **Performance Management & Appraisal Module** establishes an objective, data-driven, and transparent framework to align individual employee contributions with organizational business targets. It provides:
1. **Goal Alignment (OKRs & KRAs):** Cascades strategic corporate goals into individual, measurable Key Result Areas (KRAs) with enforced 100% weightages.
2. **Multi-Stage Review Architecture:** Coordinates structured evaluations through Employee Self-Reviews, Line Manager Appraisals, HOD Calibration, and HR Governance.
3. **Standardized Rubrics:** Uses balanced scorecards combining quantitative KRAs (e.g., production efficiency, machine uptime) and behavioral competencies (e.g., leadership, safety compliance, teamwork).
4. **9-Box Talent Grid:** Plots performance against leadership potential to identify key talent, future leaders, and flight risks.
5. **Direct Integration with Rewards & Development:** Directly powers Merit Salary Increments, Promotions, Performance Improvement Plans (PIPs), and Training Needs Identification (TNI).

---

## 2. Role-Based Access & Responsibilities

| Role | Performance Responsibilities | Menus Accessed |
| :--- | :--- | :--- |
| **HR Performance Administrator** | Creates appraisal cycles, maintains KPI library, designs rating templates, monitors evaluation completion rates, facilitates calibration committees. | `Performance > Cycles`, `Templates`, `KPI Library`, `Matrix`, `Increments`, `Settings` |
| **Line Manager / Appraising Supervisor** | Agrees on annual KRAs with team, conducts mid-year reviews, scores annual performance, recommends training and promotions. | `Performance > Employee KRAs`, `Goals`, `Self & Manager Reviews` |
| **Department Head (Reviewer)** | Moderates ratings across sections to eliminate bias, approves KRA assignments, reviews PIPs. | `Performance > Reviews`, `Matrix`, `PIP` |
| **Employee (Self-Appraisal)** | Updates goal progress, submits self-evaluation ratings, highlights achievements, identifies personal training needs. | `Performance > Goals`, `Reviews` (Self-Appraisal tab / ESS) |
| **Calibration Committee (MD / HR Head / GMs)** | Normalizes company-wide bell curve distribution, validates 9-box talent matrix, approves final merit increment pools. | `Performance > Matrix`, `Increments` |

---

## 3. End-to-End Performance Appraisal Lifecycle (Step-by-Step)

```mermaid
flowchart TD
    A["Phase 1: Goal Setting & KRA Assignment (Beginning of Cycle)"] --> B["Phase 2: Mid-Cycle Progress Tracking & Check-Ins"]
    B --> C["Phase 3: Launch Appraisal Cycle & Open Review Windows"]
    C --> D["Phase 4: Employee Self-Appraisal (Stage 1)"]
    D --> E["Phase 5: Line Manager Evaluation & Scoring (Stage 2)"]
    E --> F["Phase 6: HOD Moderation & Committee Calibration (Stage 3)"]
    F --> G["Phase 7: 9-Box Talent Matrix & Normalization"]
    G --> H{"Appraisal Outcome"}
    H -- "High Performer / Exceeds" --> I["Merit Increment & Promotion Pipeline"]
    H -- "Meets Expectations" --> J["Standard Increment & Training Plan"]
    H -- "Underperformer (< 2.5)" --> K["Performance Improvement Plan (PIP)"]
    I --> L["Phase 8: Close Cycle & Push to Payroll / Training"]
    J --> L
    K --> L
```

---

## 4. Stepwise Operation & Menu Navigation Guide

### Step 1: Maintaining the Master KPI & KRA Library
- **Menu Location:** `Sidebar > Performance > KPI & KRA Master Library`
- **Action Button:** Click **`+ Add KPI / KRA Definition`**.
- **Form Name:** *Key Result Area Master Configuration*
- **Fields to Configure:**
  - **KRA Title & Code:** e.g., `PROD-01: Injection Moulding Machine Uptime & OEE`.
  - **Department & Category:** *Production*, *Quality*, *Supply Chain*, *Accounts*, *HR*.
  - **Target Metric Type:**
    - `Percentage (%)`: e.g., OEE > 88%, Scrap Rate < 1.5%.
    - `Currency (PKR)`: e.g., Cost savings, Sales revenue.
    - `Numeric / Units`: e.g., Production tonnage, Audit closures.
    - `Milestone / Boolean`: e.g., ISO 9001 Recertification completed on time.
  - **Polarity:**
    - Choose **"Higher is Better"** (e.g., Output, Revenue, Safety hours).
    - Choose **"Lower is Better"** (e.g., Machine Downtime, Customer Complaints, Accident Rate).
  - **Measurement Frequency:** *Monthly*, *Quarterly*, *Annual*.

---

### Step 2: Assigning Employee KRAs & Enforcing 100% Weightage
- **Menu Location:** `Sidebar > Performance > Employee KRA Assignments`
- **Action Button:** Select employee and click **`+ Assign KRAs`**.
- **Rules of Assignment:**
  - Assign between **3 to 7 core KRAs** per employee. Fewer than 3 fails to cover the job scope; more than 7 dilutes focus.
  - Allocate a percentage weightage to each KRA (minimum 10% per KRA).
  - **System Validation Rule:** The sum of all assigned KRA weightages **MUST equal exactly 100%**. The system locks submission if the total is less than or greater than 100%.
  - Both employee and Line Manager sign off on the agreed KRAs at the start of the fiscal year.

---

### Step 3: Setting Behavioral Competencies & Rating Scales
- **Menu Location:** `Sidebar > Performance > Competencies & Rating Scales`
- **Purpose:** Define standard qualitative competencies expected across all job grades.
- **Standard Competencies Configured:**
  - *Core Values & Integrity:* Ethical adherence, attendance punctuality, company asset care.
  - *Job Knowledge & Functional Expertise:* Technical proficiency in role.
  - *Problem Solving & Analytical Thinking:* Root cause analysis, continuous improvement.
  - *Communication & Teamwork:* Cross-departmental coordination, active listening.
  - *Leadership & People Development:* (Mandatory for supervisory and managerial grades).
- **Standard 5-Point Rating Scale:**
  - **1 — Unsatisfactory:** Consistently fails to meet acceptable standards; requires immediate intervention.
  - **2 — Needs Improvement:** Meets some expectations but inconsistent; requires coaching.
  - **3 — Meets Expectations:** Consistently achieves assigned standards and targets; dependable contributor.
  - **4 — Exceeds Expectations:** Regularly surpasses targets; demonstrates initiative and high competence.
  - **5 — Exceptional / Role Model:** Outstanding achievements; sets new industry benchmarks; coaches others.

---

### Step 4: Designing Appraisal Templates
- **Menu Location:** `Sidebar > Performance > Appraisal Templates`
- **Action Button:** Click **`+ Create Template`**.
- **Form Name:** *Performance Appraisal Template Builder*
- **Configuration Sections:**
  - **Audience:** Select target employee category (e.g., *Executive & Management Template*, *Factory Supervisory Template*, *Plant Worker Template*).
  - **Weightage Distribution:**
    - Quantitative KRAs: e.g., **70%** of total score.
    - Behavioral Competencies: e.g., **20%** of total score.
    - Attendance & Safety Compliance: e.g., **10%** of total score.
    - *Total Template Weightage: 100%.*
  - **Qualitative Questions:**
    - *"List major accomplishments and project milestones achieved during the period."*
    - *"What operational hurdles hindered your target achievement?"*
    - *"What specific training or tools do you require for next year?"*

---

### Step 5: Creating & Launching an Appraisal Cycle
- **Menu Location:** `Sidebar > Performance > Appraisal Cycle Engine`
- **Action Button:** Click **`+ Launch New Cycle`**.
- **Form Name:** *Appraisal Cycle Setup*
- **Key Parameters:**
  - **Cycle Title:** e.g., *Annual Performance Appraisal FY 2026-27*.
  - **Assessment Period:** Start Date (e.g., `2026-07-01`) to End Date (`2027-06-30`).
  - **Eligibility Cut-off Date:** Employees joined on or before this date are eligible (e.g., employees must have completed at least 90 days of service).
  - **Review Windows & Deadlines:**
    - Stage 1: Employee Self-Appraisal Window (e.g., 10 calendar days).
    - Stage 2: Line Manager Review Window (e.g., 14 calendar days).
    - Stage 3: HOD Moderation Window (e.g., 7 calendar days).
    - Stage 4: HR Normalization & Calibration Window.
  - **Status Management:** Set status to **`ACTIVE`** to open the cycle for submissions.

---

### Step 6: Conducting Appraisals (The 4-Stage Review Engine)
- **Menu Location:** `Sidebar > Performance > Self & Manager Evaluations`
- **The Evaluation Process:**
  - **Stage 1 (Employee Self-Review):**
    - Employee logs in to ESS or accesses their review card.
    - Reviews each assigned KRA and enters actual achieved numbers vs target.
    - Self-rates each KRA and competency from 1 to 5.
    - Submits self-review to Line Manager. Status becomes `SUBMITTED_TO_MANAGER`.
  - **Stage 2 (Line Manager Evaluation):**
    - Manager accesses team review dashboard.
    - Reviews employee’s self-rating and enters **Manager Rating (1 to 5)** with justification comments for each KRA.
    - Rates behavioral competencies.
    - Selects overall recommendation: *Promotion Ready*, *Maintain in Current Role*, *Lateral Transfer*, or *PIP Candidate*.
    - Proposes specific **Training Needs** for employee development.
    - Submits to Department Head. Status becomes `SUBMITTED_TO_HOD`.
  - **Stage 3 (Department Head Review & Moderation):**
    - HOD reviews distribution across all supervisors to prevent score inflation (leniency bias) or overly harsh scoring (strictness bias).
    - Adds moderation remarks and approves score.
  - **Stage 4 (HR Governance & Final Lock):**
    - HR reviews system scores and locks the review for calibration.

---

### Step 7: 9-Box Talent Matrix & Calibration Committee
- **Menu Location:** `Sidebar > Performance > 9-Box Talent Matrix & Calibration`
- **How It Works:**
  - Evaluates each employee on two axes:
    - **X-Axis (Performance):** Based on the final calculated appraisal score (Low, Medium, High).
    - **Y-Axis (Potential):** Based on managerial potential assessment (Low, Medium, High).
  - The System plots employees into 9 quadrants:
    1. **Star / High Potential:** High Performance + High Potential *(Priority for fast-track promotion and leadership succession)*.
    2. **High Professional:** High Performance + Medium Potential *(Key operational workhorses)*.
    3. **Enigma / Inconsistent:** Low Performance + High Potential *(Needs mentoring and target realignment)*.
    4. **Underperformer / Risk:** Low Performance + Low Potential *(Requires immediate PIP or exit review)*.
  - Calibration Committee adjusts boundary cases to ensure an equitable bell curve across departments.

---

### Step 8: Actioning Outcomes — Increments & Promotions
- **Menu Location:** `Sidebar > Performance > Merit Increments & Promotions`
- **Action:** Connects appraisal results directly with annual compensation reviews:
  - System applies the company's approved **Merit Matrix**:
    - *Score 4.5 – 5.0 (Exceptional):* Recommended Merit Increment: **15% – 20%**
    - *Score 3.8 – 4.4 (Exceeds):* Recommended Merit Increment: **10% – 14%**
    - *Score 3.0 – 3.7 (Meets):* Recommended Merit Increment: **6% – 9%**
    - *Score 2.5 – 2.9 (Needs Improvement):* Recommended Merit Increment: **0% – 4%**
    - *Score < 2.5 (Unsatisfactory):* **0% Increment + Enrolled in PIP**
  - Promotion nominations are routed directly to the `Movement > Promotions` workflow.
  - Approved salary increments are automatically staged for push into the `Payroll > Increments` engine.

---

### Step 9: Actioning Outcomes — Performance Improvement Plans (PIP)
- **Menu Location:** `Sidebar > Performance > Improvement Plans (PIP)`
- **Action Button:** Click **`+ Initiate PIP`**.
- **Mandatory Requirements:**
  - Assigned for any employee scoring below 2.5 or identified as an underperformer.
  - Duration: Strictly **30, 60, or 90 calendar days**.
  - Document specific performance deficiencies with baseline metrics.
  - Set 3 to 5 clear, achievable, weekly milestone targets.
  - Assign a mentor/senior guide and define company support provided.
  - Schedule mandatory bi-weekly review meetings.
- **PIP Closure Decisions:**
  - **`Successfully Completed`:** Employee restored to good standing.
  - **`Extension Approved`:** One-time extension (maximum 30 days) if tangible improvement is evident.
  - **`Unsuccessful / Exit Action`:** If targets are not met, formal separation/termination proceedings are initiated with full documented audit evidence.

---

## 5. What to Do (DO's — Operational Best Practices)

> [!TIP]
> 1. **Finalize KRAs at the Beginning of the Cycle:** Never wait until the end of the year to write KRAs. Agree upon and lock KRAs within the first 30 days of the fiscal year.
> 2. **Ensure Every KRA is S.M.A.R.T.:** Specific, Measurable, Achievable, Relevant, and Time-bound. Use concrete numbers (e.g., *"Reduce machine downtime from 4% to 2.5% by Q3"*) rather than vague statements (*"Improve efficiency"*).
> 3. **Conduct Continuous Feedback Check-ins:** Do not let the annual review be a surprise. Hold quarterly 1-on-1 progress reviews so employees know where they stand before the final score.
> 4. **Enforce 100% Total KRA Weightage:** Always verify that an employee's assigned KRA percentages total exactly 100% before approving their goal sheet.
> 5. **Document Evidence for Extreme Ratings:** When awarding a top rating (5) or bottom rating (1), managers must provide written documented evidence and metrics in the comments box.
> 6. **Calibrate Across Departments:** Conduct calibration committee sessions before publishing scores to prevent grade inflation by lenient managers and grade depression by strict managers.

---

## 6. What NOT to Do (DON'Ts — Critical Compliance Pitfalls)

> [!CAUTION]
> 1. **DO NOT Grade Based on Personal Likings or Recency Bias:** Appraisers must evaluate the entire 12-month cycle, not just events from the past two weeks.
> 2. **DO NOT Close a Cycle with Incomplete Reviews:** Never close an appraisal cycle while employee self-reviews or manager reviews are lingering in draft. Use system reminders to enforce deadlines.
> 3. **DO NOT Initiate PIP as a Punitive or Retaliatory Measure:** A PIP is a genuine, structured rehabilitation tool designed to help employees succeed. Never use it without clear factual evidence of performance deficiency.
> 4. **DO NOT Promise Salary Increments Prior to Committee Calibration:** Managers must never verbally guarantee specific percentage increments or promotions to subordinates before official HR calibration is complete.
> 5. **DO NOT Assign KRAs That Employees Cannot Directly Influence:** Do not hold junior staff accountable for high-level company metrics over which they have no operational control.
> 6. **DO NOT Overwrite Submitted Employee Self-Reviews:** Managers must never alter or delete an employee's self-evaluation comments. Differences in opinion must be reflected in the manager's separate rating column.

---

## 7. Inter-Module Integration Points

| Performance Event | Destination HRMS Module | Integrated Outcome |
| :--- | :--- | :--- |
| Performance Deficiencies / Skill Gaps Logged | **Training & Development** | Automatically creates Training Needs Identification (TNI) records in `Training > Needs`. |
| Approved Merit Increment Percentage | **Payroll Module** | Feeds directly into `Payroll > Increments` and `Payroll > Revisions` for effective date processing. |
| Approved Promotion Recommendation | **Personnel & Movement** | Initiates formal promotion workflow in `Movement > Promotions` updating Designation and Grade. |
| Unsuccessful PIP Finalized | **Separation & Offboarding** | Transfers documented case history to `Personnel > Resignations & Terminations`. |
| Probation Appraisal Completed | **Onboarding Module** | Formally updates probation status in `Onboarding > Probation Setup` and issues confirmation letter. |

---
*End of Module 03 Manual: Performance Management & Appraisal Engine.*
