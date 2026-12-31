# Enterprise HRMS — Standard Operating Procedure Manual
# Module 04: Training & Employee Development

**Document Version:** 1.0  
**Effective Date:** Fiscal Year 2026–2027  
**Module Code:** `TRN-SOP-04`  
**Target Audience:** HR Training Officers, Plant Safety Trainers, Department Managers, Internal Trainers, Employees  

---

## 1. Executive Summary & Purpose

The **Training & Employee Development Module** provides an end-to-end framework to build workforce capabilities, ensure statutory plant safety compliance, and nurture leadership talent. It governs:
1. **Training Needs Identification (TNI / TNA):** Systematically aggregates skill deficiencies identified during annual performance appraisals, safety audits, and managerial nominations.
2. **Master Curriculum & Trainer Management:** Maintains course catalogs, internal Subject Matter Experts (SMEs), and approved external training vendors.
3. **Session Scheduling & Interactive Calendar:** Manages batch schedules, plant venue bookings, and participant invitations without disrupting plant shifts.
4. **Attendance & Cost Budget Governance:** Tracks participant attendance hours and records direct training costs against department fiscal budgets.
5. **Kirkpatrick Effectiveness Evaluation:** Measures training impact across Reaction (feedback), Learning (pre/post-tests), and Behavioral Change (manager follow-up).
6. **Mandatory Certification Expiry Monitoring:** Monitors critical industrial licenses (e.g., Boiler Operator, Forklift driver, First Aid, ISO Lead Auditor) to ensure zero statutory non-compliance.

---

## 2. Role-Based Access & Responsibilities

| Role | Training Responsibilities | Menus Accessed |
| :--- | :--- | :--- |
| **Training & Development Officer** | Manages course catalog, schedules sessions, assigns trainers, tracks budget, analyzes evaluations, monitors certifications. | All Training Sub-menus |
| **Plant Safety Officer (EHS)** | Organizes and conducts mandatory safety courses (Fire fighting, Chemical handling, Machine guarding, First aid). | `Training > Programs`, `Sessions`, `Certifications` |
| **Line Manager / Department Head** | Submits Training Requests (MSS), nominates participants, approves employee requests, completes 90-day post-training behavioral reviews. | `Training > Requests`, `Enrollment`, `Evaluations` |
| **Trainer (Internal or External)** | Delivers course curriculum, conducts assessments, marks attendance logs, submits session feedback. | `Training > Sessions`, `Attendance`, `Evaluations` |
| **Employee / Participant** | Submits ad-hoc training requests (ESS), attends scheduled sessions, completes pre/post tests, submits course feedback. | `Training > Requests`, `Calendar`, `Evaluations` |

---

## 3. End-to-End Training Lifecycle (Step-by-Step)

```mermaid
flowchart TD
    A["Step 1: Training Needs Identification (TNI / TNA & Appraisal Gaps)"] --> B["Step 2: Course Catalog & Curriculum Setup"]
    B --> C["Step 3: Trainer & Vendor Onboarding"]
    C --> D["Step 4: Scheduling Batches & Training Calendar"]
    D --> E["Step 5: Participant Nomination & Enrollment"]
    E --> F["Step 6: Session Delivery & Daily Attendance Tracking"]
    F --> G["Step 7: Direct Cost Allocation & Budget Tracking"]
    G --> H["Step 8: Post-Training Evaluation (Reaction & Learning Tests)"]
    H --> I["Step 9: Certification Issuance & Expiry Monitoring"]
    I --> J["Step 10: Skills Matrix Updating & 90-Day Behavioral Review"]
```

---

## 4. Stepwise Operation & Menu Navigation Guide

### Step 1: Consolidating Training Needs (TNI / TNA)
- **Menu Location:** `Sidebar > Training > Training Needs (TNI / TNA)`
- **How Needs Enter the System:**
  1. **Automatic Feed from Performance Appraisals:** Skill gaps and development recommendations submitted by Line Managers during appraisal cycles automatically populate this view.
  2. **Direct Department Needs Analysis:** Click **`+ Add Identified Training Need`**.
- **Data to Enter:**
  - Department & Plant Location.
  - Job Role / Designation affected.
  - Core Competency Gap (e.g., *PLC Troubleshooting*, *Injection Moulding Die Maintenance*, *Advanced Excel Financial Modelling*).
  - Urgency Level: *Statutory Compliance (Immediate)*, *Operational Priority (Within 30 Days)*, *Developmental (Within Fiscal Year)*.
  - Estimated Number of Employees requiring training.

---

### Step 2: Employee & Manager Training Requests
- **Menu Location:** `Sidebar > Training > Training Requests`
- **Purpose:** Workflow for ad-hoc or urgent training requests initiated via ESS or MSS.
- **Action Button:** Click **`+ New Training Request`**.
- **Data to Enter:**
  - Employee Code / Name and Department.
  - Requested Program Title & Justification.
  - Preferred Training Window & Proposed Cost (if external).
- **Approval Engine:**
  - Routes to Line Manager -> Department Head -> HR Training Manager.
  - Once approved, system flags the candidate for batch enrollment.

---

### Step 3: Setting Up Programs in the Master Course Catalog
- **Menu Location:** `Sidebar > Training > Training Programs`
- **Action Button:** Click **`+ Add Training Program`**.
- **Form Name:** *Curriculum Master Configuration*
- **Key Fields:**
  - **Program Title & Code:** e.g., `SAF-101: Plant Fire Safety & Emergency Evacuation`.
  - **Category:** *Technical / Machine Operation*, *Safety & Environment (EHS)*, *Quality & ISO Standards*, *Leadership & Soft Skills*, *Statutory Compliance*.
  - **Program Delivery Mode:** *Classroom*, *Hands-on Shop Floor*, *Virtual / Online*, *External Workshop*.
  - **Total Training Duration:** Total hours (e.g., 8 hours or 2 days).
  - **Target Audience:** *Executive*, *Staff*, *Plant Supervisors*, *Machine Operators*.
  - **Certification Validity:** If course grants a certificate, set validity period (e.g., *1 Year*, *2 Years*, *Permanent*).
  - **Learning Objectives & Syllabus:** Detailed bulleted breakdown.

---

### Step 4: Registering Providers & Trainers
- **Menu Location:** `Sidebar > Training > Training Providers` & `Training > Internal & External Trainers`
- **Providers Setup (`Training > Training Providers`):**
  - Add external institutes, universities, or certification bodies (e.g., *TUV Austria*, *SGS*, *PIM*, *Skill Development Council*).
  - Record NTN, contact person, verified credentials, and vendor evaluation ratings.
- **Trainers Setup (`Training > Internal & External Trainers`):**
  - Add internal SMEs (Senior Plant Engineers, Quality Managers) or external contracted instructors.
  - Record qualifications, specialties, bio, hourly trainer fee (if applicable), and historical student satisfaction scores.

---

### Step 5: Scheduling Sessions & Publishing to the Training Calendar
- **Menu Location:** `Sidebar > Training > Sessions & Batches` & `Training > Training Calendar`
- **Action Button:** Click **`+ Schedule New Batch`**.
- **Form Name:** *Training Session Scheduler*
- **Session Details:**
  - Select Program from catalog and assign Lead Trainer.
  - Plant Location & Specific Venue (e.g., *Plant 1 — Main Training Auditorium*, *QC Lab 2*).
  - Start Date, End Date, Start Time, and End Time.
  - Maximum Batch Capacity (standard: 15 to 25 participants to ensure effective engagement).
  - Shift Coordination Notes (ensures factory shift coverage).
- **Interactive Calendar View (`Training > Training Calendar`):**
  - Review scheduled sessions in month/week view to prevent scheduling conflicts with plant shutdowns, audits, or peak production runs.

---

### Step 6: Participant Nomination & Enrollment
- **Menu Location:** `Sidebar > Training > Participant Enrollment`
- **Action Button:** Click **`+ Enroll Participants`**.
- **Enrollment Methods:**
  - **By Approved TNI / Training Request:** Automatically pull employees flagged with matching training needs.
  - **By Department / Designation Bulk Selection:** e.g., enroll all *Forklift Drivers* for mandatory recertification.
  - **Individual Employee Selection:** Search by Employee Code or Name.
- **System Safeguards:** Prevents double-booking an employee who is already enrolled in another overlapping session or marked on approved annual leave.
- **Notifications:** Dispatches digital session invites to employees and alerts their Line Managers.

---

### Step 7: Attendance & Daily Session Log Tracking
- **Menu Location:** `Sidebar > Training > Attendance & Log Tracking`
- **Action:** Open scheduled session roster on the day of training.
- **Marking Attendance:**
  - Mark each participant as **`PRESENT`**, **`LATE`**, or **`ABSENT`**.
  - Log actual attended hours (e.g., 8 of 8 hours, or 4 of 8 hours).
  - System automatically computes individual and batch completion percentages.
  - Participants with attendance below 80% are flagged as `INCOMPLETE` and cannot be awarded course completion certificates.

---

### Step 8: Training Costs & Budget Management
- **Menu Location:** `Sidebar > Training > Training Costs & Budget`
- **Action Button:** Click **`Log Session Expenses`**.
- **Direct Expense Categories:**
  - Trainer Honorarium / Consultant Fee.
  - Venue Rental & Equipment Hire.
  - Training Manuals, Stationery & Printing.
  - Refreshments & Lunch Catering.
  - External Certification / Examination Fees.
  - Travel & Accommodation (for external/out-station training).
- **Budget Tracking:**
  - System charges logged expenses against the allocated Department Training Budget.
  - Calculates **Cost per Employee Trained** and **Cost per Training Hour**.

---

### Step 9: Post-Training Evaluations (Kirkpatrick 3-Tier Model)
- **Menu Location:** `Sidebar > Training > Evaluations & Feedback`
- **Evaluation Tiers:**
  1. **Level 1 — Participant Reaction (Post-Course Feedback):**
     - Participants complete digital feedback rating course content, trainer effectiveness, practical relevance, and venue facilities (Scale 1 to 5).
  2. **Level 2 — Learning Assessment (Knowledge Gain):**
     - Record Pre-Test Score (baseline before training) vs Post-Test Score (knowledge after training).
     - System calculates knowledge gain percentage (`Post-Test % - Pre-Test %`).
  3. **Level 3 — Behavioral Impact (90-Day Manager Review):**
     - After 90 days, the HRMS automatically triggers a review notification to the participant’s Line Manager asking:
       - *"Has the employee applied the learned skills on the job?"*
       - *"Has defect rate or operational speed improved?"*
       - Rating (1 to 5) with managerial evidence.

---

### Step 10: Certifications & Statutory Expiry Monitoring
- **Menu Location:** `Sidebar > Training > Certifications & Expiry`
- **Purpose:** Protect the organization against legal and ISO compliance penalties.
- **Features:**
  - Issues official digital completion certificates with verification QR codes.
  - Tracks mandatory industrial licenses:
    - *Boiler Operator Certificate*
    - *Forklift Driving License*
    - *Certified First Aider (St. John / Red Crescent)*
    - *Certified Fire Fighting Team Member*
    - *ISO 9001 / 14001 / 45001 Internal Auditor*
  - **Automated Renewal Alerts:** System generates proactive warnings **60 days, 30 days, and 15 days** prior to certificate expiration to schedule re-certification batches before licenses lapse.

---

### Step 11: Skills Matrix & Individual Development Plans (IDP)
- **Menu Location:** `Sidebar > Training > Skills Matrix & Gaps` & `Training > Development Plans (IDP)`
- **Skills Matrix:**
  - Displays team skill proficiencies on a 4-tier scale:
    - *Level 1: Novice (Understands basics; requires supervision)*
    - *Level 2: Competent (Can perform independently)*
    - *Level 3: Advanced (Solves complex issues; high efficiency)*
    - *Level 4: Master / Trainer (Can train and coach others)*
  - Completing certified training automatically increments the employee’s skill level in the matrix.
- **Individual Development Plans (IDP):**
  - Formulates a personalized 1-year career development roadmap for high-potential employees identified in the 9-Box Talent Matrix.

---

## 5. What to Do (DO's — Operational Best Practices)

> [!TIP]
> 1. **Coordinate Scheduling with Factory Shift Roster:** Always check production shift requirements before scheduling plant personnel. Stagger batches (e.g., 50% of operators in Batch 1, 50% in Batch 2) so manufacturing never stops.
> 2. **Enforce Attendance Pre-Requisites for Certification:** Strictly enforce the rule that no employee receives a course certificate unless they achieve at least 80% attendance and a passing post-test score.
> 3. **Conduct Pre-Tests and Post-Tests for Technical Programs:** Always administer a short 10-question pre-test and post-test. This proves tangible ROI (knowledge increase) to executive management.
> 4. **Monitor Certification Expiry 60 Days in Advance:** Regularly check the `Certifications & Expiry` dashboard to initiate refresher courses before safety licenses lapse.
> 5. **Gather Internal Trainer Feedback Scores:** Review student satisfaction scores for internal trainers. Reward top internal trainers to encourage a culture of continuous knowledge sharing.
> 6. **Record Every Direct Rupee Spent:** Accurately enter all trainer fees, catering, and materials into `Training Costs & Budget` to maintain clean audit records and compute exact per-employee training costs.

---

## 6. What NOT to Do (DON'Ts — Critical Compliance Pitfalls)

> [!CAUTION]
> 1. **DO NOT Issue Completion Certificates for Incomplete Attendance:** Never award a certificate to an employee who left early or skipped crucial session modules. This violates ISO audit standards.
> 2. **DO NOT Allow Untrained Personnel to Operate Dangerous Machinery:** Never assign workers to boilers, chemical mixing tanks, or high-speed packaging lines without verified, active safety certifications on record.
> 3. **DO NOT Exceed Maximum Batch Capacities:** Never overcrowd technical training sessions with 40–50 participants when the venue or equipment only supports 20. Overcrowding destroys learning retention.
> 4. **DO NOT Overlook the 90-Day Behavioral Evaluation:** Do not stop at immediate reaction feedback. The true value of training is on-the-job application; ensure managers complete the Level 3 behavioral review.
> 5. **DO NOT Conduct Training Without Prior Budget Approval:** Never book costly external training providers or hotels without verified funds in the Department Training Budget.
> 6. **DO NOT Delete Expired Certifications:** Retain expired licenses in the historical record. They prove that the employee held valid qualifications during past production runs and statutory inspections.

---

## 7. Inter-Module Integration Points

| Training Event | Target HRMS Module | Integrated Outcome |
| :--- | :--- | :--- |
| Performance Appraisal Gaps Identified | **Performance Management** | Syncs identified needs from `Performance > Reviews` directly into `Training > Needs (TNI)`. |
| Safety Course Completed | **Health, Safety & Environment (EHS)** | Updates employee compliance profile in `Safety > Safety Training Records`. |
| Skill Level Advanced in Matrix | **Movement & Promotions** | Qualifies employee for promotion consideration in `Movement > Promotions`. |
| Training Costs Logged | **Finance & Cost Centres** | Accrues direct expenses against requesting department's financial cost centre. |
| Scheduled Training Hours Logged | **Time & Attendance** | Syncs with `Attendance > Daily Logs` to mark official training duty (`ON_TRAINING_DUTY`) instead of absent. |

---
*End of Module 04 Manual: Training & Employee Development.*
