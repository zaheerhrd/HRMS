# Enterprise HRMS — Standard Operating Procedure Manual
# Module 02: Employee Onboarding & Induction

**Document Version:** 1.0  
**Effective Date:** Fiscal Year 2026–2027  
**Module Code:** `ONB-SOP-02`  
**Target Audience:** HR Officers, Plant Admin Officers, IT Administrators, Safety Officers, Line Managers, Store Keepers  

---

## 1. Executive Summary & Purpose

The **Employee Onboarding & Induction Module** governs the seamless transition of new hires from candidate status into fully registered, legally compliant, equipped, and productive employees. It ensures that every new hire:
1. **Has a Verified Digital Profile:** Fully documented with verified CNIC, demographics, educational credentials, and verified bank account details.
2. **Is Formally Allocated:** Assigned an official Employee Code, designated company, plant location, cost centre, grade, and line manager.
3. **Is Fully Equipped on Day 1:** Issued appropriate IT assets, tools, uniform, and Personal Protective Equipment (PPE).
4. **Is Safely Inducted:** Oriented with plant safety standards, company policies, attendance shifts, and system credentials.
5. **Enters the Payroll Engine Correctly:** Configured with active bank and attendance links so their first salary is calculated accurately without manual intervention.

---

## 2. Role-Based Access & Responsibilities

| Role | Key Onboarding Responsibilities | Menus Accessed |
| :--- | :--- | :--- |
| **HR Operations / Onboarding Officer** | Confirms joining date, creates official employee record, verifies documents, coordinates orientation, sets up probation. | `Onboarding > Pending Joinings`, `Registration`, `Verification`, `Orientation`, `Probation` |
| **Plant Admin / HR Officer** | Allocates department, section, shift, attendance schedule, and uniform/PPE. | `Onboarding > Dept & Position`, `Shift Allocation`, `Uniform & PPE` |
| **IT Systems Administrator** | Provisions corporate email, HRMS user login credentials, ERP access, and IT equipment. | `Onboarding > System Access`, `Onboarding > Assets Issuance` |
| **Safety Officer (EHS)** | Delivers plant safety induction and verifies PPE compliance for factory personnel. | `Onboarding > Orientation`, `Onboarding > Uniform & PPE` |
| **Line Manager / Department Head** | Conducts departmental introduction, assigns initial work buddy/mentor, signs off on 30/60/90 day probation reviews. | `Onboarding > Orientation`, `Onboarding > Probation Setup` |

---

## 3. End-to-End Onboarding Lifecycle (Step-by-Step)

```mermaid
flowchart TD
    A["Step 1: Pending Joinings Tracking"] --> B{"Did Candidate Report?"}
    B -- "No-Show" --> C["Mark No-Show with Reason"]
    B -- "Reported on Day 1" --> D["Step 2: Confirm Joining Date"]
    D --> E["Step 3: Official Employee Registration & Code Generation"]
    E --> F["Step 4: Document Verification (CNIC, Education, Medical)"]
    F --> G["Step 5: Department & Position Allocation"]
    G --> H["Step 6: Shift & Attendance Roster Allocation"]
    H --> I["Step 7: Assets & Equipment Issuance (IT, SIM, Tools)"]
    I --> J["Step 8: Uniform & Safety PPE Issuance"]
    J --> K["Step 9: System User Accounts & Biometric ID Enrollment"]
    K --> L["Step 10: Orientation & Safety Induction"]
    L --> M["Step 11: Company Policy Acknowledgement & Sign-off"]
    M --> N["Step 12: Probation Setup (30 / 60 / 90 Days)"]
    N --> O["Step 13: Graduation to Completed Onboarding"]
```

---

## 4. Stepwise Operation & Menu Navigation Guide

### Step 1: Tracking Upcoming Joinings & Confirming Day 1 Arrival
- **Menu Location:** `Sidebar > Onboarding > Pending Joinings`
- **Purpose:** Monitor candidates who accepted formal offers and are scheduled to report.
- **Actions:**
  - Locate candidate by Name, Offer Reference, or Expected Joining Date.
  - **If Candidate Reports to Work:**
    - Click **`Confirm Joining`**.
    - In the confirmation modal, enter the **Actual Joining Date** (defaults to today's date) and add joining notes.
    - Click **`Submit Confirmation`**. Status changes from `PENDING_JOINING` to `JOINED`.
  - **If Candidate Fails to Report (No-Show):**
    - Click **`Mark No-Show`**.
    - Document reason (*Candidate unresponsive*, *Accepted competing offer*, *Personal emergency*).
    - Status changes to `NO_SHOW`, and notification alerts the Hiring Manager to reopen the vacancy.

---

### Step 2: Official Employee Registration (Profile Creation)
- **Menu Location:** `Sidebar > Onboarding > Employee Registration`
- **Action Button:** On the joined candidate's row, click **`Register Employee`**.
- **Form Name:** *Employee Master Record Initialization*
- **Crucial Information to Fill:**
  1. **System Identifier:**
     - Select Company and Plant.
     - System automatically assigns the next sequential **Official Employee Code** (e.g., `EMP-10482` or `C-10165`).
  2. **Personal & Contact Details:**
     - First Name & Last Name (Note: Single-name employees are supported by entering a clean space in the last name field).
     - Father / Husband Name, CNIC Number (13 digits), Date of Birth, Gender, Marital Status, Blood Group.
     - Mobile Number, Official Email (`@company.com`), Personal Email.
     - Residential Address Line, City, and Province (selected from standardized Demographic Masters).
  3. **Demographics Master Validation:**
     - Religion: Select from approved list (e.g., *Islam*, *Christianity*, *Hinduism*).
     - Nationality: Select from approved list (e.g., *Pakistani*).
     - Province & City: Selected from pre-configured Geographic Masters to maintain reporting integrity.
  4. **Bank & Payroll Compensation Details:**
     - Bank Name: Select strictly from the **Bank Master Catalog** (e.g., *Habib Bank Limited (HBL)*, *Bank Alfalah*, *Meezan Bank*).
     - Bank Branch Name / Code.
     - Account Title (must exactly match CNIC name).
     - Account Number & 24-character International Bank Account Number (IBAN).
     - Payment Mode: `Bank Transfer` or `Cash`.
- **Submitting:** Click **`Create Official Employee Record`**.

---

### Step 3: Document Verification & Archival
- **Menu Location:** `Sidebar > Onboarding > Document Verification`
- **Action:** Open employee verification folder and review submitted physical/digital documents.
- **Mandatory Documents Checklist:**
  - Sighted Original CNIC / National Identity Card copy.
  - Verified Academic Degrees & Transcripts.
  - Experience & Relieving Letters from previous employers.
  - Salary Slips / Bank Statement from previous employer.
  - Character / Police Verification Certificate.
  - Pre-employment Medical Fitness Certificate (`FIT_FOR_DUTY`).
  - Signed Copy of Accepted Offer Letter.
  - 4 Passport-size photographs with blue/white background.
- **Verification Status per Document:**
  - Mark each item as **`VERIFIED`**, **`PENDING`**, or **`REJECTED`**.
  - If a document is missing with special management permission (e.g., degree pending university release), mark as **`EXCEPTION_APPROVED`** with a documented commitment deadline date.

---

### Step 4: Department & Position Allocation
- **Menu Location:** `Sidebar > Onboarding > Dept & Position`
- **Action:** Verify and lock the organizational structure placement.
- **Fields to Confirm:**
  - Company Legal Entity & Physical Plant / Branch Location.
  - Operational Department (e.g., *Production*, *Quality Assurance*, *Finance*).
  - Operational Section / Unit (e.g., *Blow Moulding*, *Finished Goods Packaging*).
  - Headcount Position (locks approved headcount).
  - Designation (official job title) & Grade (e.g., *G-05*).
  - Direct Reporting Line Manager (Manager Name and Employee ID).

---

### Step 5: Shift Allocation & Attendance Roster
- **Menu Location:** `Sidebar > Onboarding > Shift Allocation`
- **Action Button:** Click **`Assign Shift Schedule`**.
- **Data to Enter:**
  - Select Employee.
  - Shift Rule:
    - *Morning General Shift (08:30 AM – 05:30 PM)*
    - *Production Shift A (06:00 AM – 02:00 PM)*
    - *Production Shift B (02:00 PM – 10:00 PM)*
    - *Production Shift C (10:00 PM – 06:00 AM)*
  - Grace Period: Assigned grace minutes for punch-in (standard: 15 minutes).
  - Rest Day / Weekly Off: Standard Sunday or rotating roster off-day.
  - Effective From Date: Employee's Day 1.

---

### Step 6: Assets & Equipment Issuance
- **Menu Location:** `Sidebar > Onboarding > Assets Issuance`
- **Action Button:** Click **`+ Issue Asset`**.
- **Data to Enter:**
  - Select Employee.
  - Asset Category: *Laptop / PC*, *Mobile Device*, *Corporate SIM Card*, *Access Door Keycard*, *Specialized Tool Kit*.
  - Asset Tag / Serial Number.
  - Manufacturer, Model, and Current Condition (*Brand New*, *Excellent*, *Good*).
  - Handover Date and Estimated Return Date (if temporary).
  - Attach scanned copy of signed **Asset Handover & Responsibility Form**.

---

### Step 7: Uniform & Safety PPE Issuance (Manufacturing/Plant Personnel)
- **Menu Location:** `Sidebar > Onboarding > Uniform & PPE`
- **Action Button:** Click **`Issue Uniform & PPE Kit`**.
- **Items Allocated by Job Category:**
  - Safety Shoes (Steel Toe) — Size recorded.
  - Safety Helmet / Hard Hat (Color coded by function: White for Executives/Engineers, Yellow for Operators, Blue for Electrical).
  - High-Visibility Safety Vest.
  - Ear Protection / Safety Goggles / Respirator Masks (where applicable).
  - Factory Uniform Pairs (Number of sets and sizes).
- **Issuance Log:** Record store issuance voucher number and date.

---

### Step 8: System Access & Biometric Enrollment
- **Menu Location:** `Sidebar > Onboarding > System Access`
- **Action:** Provision IT and physical facility access:
  - **Biometric Machine ID:** Register employee’s fingerprint/facial template into the plant biometric attendance terminal with their Employee Code.
  - **HRMS User Account:** Generate user login account with assigned RBAC Role (e.g., *Employee Self Service (ESS)* or *Department Manager (MSS)*).
  - **Corporate Email:** Provision official email address and configure initial temporary password.
  - **ERP / Production Software Access:** Send access request to ERP Admin.

---

### Step 9: Day 1 Orientation & Safety Induction
- **Menu Location:** `Sidebar > Onboarding > Orientation`
- **Action Button:** Click **`Log Orientation Session`**.
- **Curriculum Covered:**
  - Corporate background, business vision, and organizational values.
  - Plant layout, emergency evacuation routes, and first aid locations.
  - Factory working hours, canteen rules, tea breaks, and transport routes.
  - Introduction to Department Head and peer team.
  - Assignment of an Onboarding Buddy / Mentor.
  - Log Orientation Completion Date and Sign-off by EHS Safety Officer & HR.

---

### Step 10: Company Policy Acknowledgement & Digital Sign-off
- **Menu Location:** `Sidebar > Onboarding > Policy Sign-off`
- **Action:** Record employee confirmation of key corporate policies:
  - Employee Code of Conduct & Ethics.
  - Plant Health, Safety, and Environment (HSE) Regulations.
  - IT Security, Social Media, and Data Confidentiality Policy.
  - Prevention of Workplace Harassment Policy.
  - Leave, Attendance, and Overtime Rules.
- **Method:** Digital acknowledgement via HRMS portal or uploaded signed handbook declaration form.

---

### Step 11: Probation Setup & Evaluation Schedule
- **Menu Location:** `Sidebar > Onboarding > Probation Setup`
- **Action Button:** Click **`Configure Probation Schedule`**.
- **Data to Enter:**
  - Probation Duration: Standard 3 Months (or 6 months for executive roles).
  - Probation Start Date: Actual Joining Date.
  - Probation End Date: Calculated automatically (e.g., 90 calendar days from start).
  - Scheduled Evaluation Milestones:
    - *30-Day Checkpoint:* Informal adaptation review with Line Manager.
    - *60-Day Checkpoint:* Progress review on assigned tasks.
    - *90-Day Final Appraisal:* Formal confirmation or extension review.
- **Alert Trigger:** Automatically schedules reminders to Line Manager 15 days before the probation end date.

---

### Step 12: Graduation to Completed Onboarding
- **Menu Location:** `Sidebar > Onboarding > Completed Onboarding`
- **Action:** When all items on the joining checklist are 100% verified and complete:
  - Click **`Finalize Onboarding & Graduate Employee`**.
  - The record moves to `COMPLETED_ONBOARDING`.
  - The employee's status in the active workforce master is set to `ACTIVE_EMPLOYEE`.

---

## 5. What to Do (DO's — Operational Best Practices)

> [!TIP]
> 1. **Confirm Actual Joining Date on Day 1:** Always confirm joining in the system on the exact morning the employee arrives. Never confirm prior to physical appearance.
> 2. **Enforce Pre-Configured Bank Selection:** Select the bank exclusively from the system's Bank Master list to prevent spelling discrepancies (e.g., *"Bank Al Habib Ltd"* vs *"BAHL"*).
> 3. **Verify Bank Account Title Against CNIC:** Ensure the bank account title matches the legal CNIC name character-for-character to avoid salary rejection by 1Link / PRISM banking switches.
> 4. **Ensure Biometric Enrollment Before First Shift Ends:** The new employee’s biometric template must be mapped to their Employee Code on Day 1 to prevent missing attendance logs.
> 5. **Inspect PPE Fit Prior to Plant Floor Access:** Never allow a worker to enter packaging or machine floor areas without certified, properly fitting safety shoes and protective gear.
> 6. **Upload Signed Asset Responsibility Forms:** Always obtain a physical or digital signature on asset issuance slips before handing over laptops, smartphones, or tool sets.

---

## 6. What NOT to Do (DON'Ts — Critical Compliance Pitfalls)

> [!CAUTION]
> 1. **DO NOT Assign Shifts or Assets to Unregistered Candidates:** Never issue equipment or assign shift schedules until the employee has been formally assigned an Employee Code in `Employee Registration`.
> 2. **DO NOT Skip Medical Fitness Clearance:** Never onboard or confirm joining for machine operators or factory labor without an authorized medical fitness certificate on record.
> 3. **DO NOT Allow Incomplete Document Verification to Linger Indefinitely:** Missing documents flagged with `EXCEPTION_APPROVED` must have a rigid cutoff date (maximum 14 days). Follow up immediately.
> 4. **DO NOT Create Duplicate Employee Profiles:** If an employee previously worked for the company, do not create a new profile. Use the re-hiring workflow or associate with previous historical records.
> 5. **DO NOT Forget to Complete Policy Sign-off:** An employee who has not signed the HSE and Safety Policy exposes the organization to massive legal liability in the event of an industrial incident.
> 6. **DO NOT Let Probation Expire Silently:** Never allow an employee's probation end date to pass without an explicit confirmation letter or formal extension on record.

---

## 7. Inter-Module Integration Points

| Onboarding Step | Target HRMS Module | Integrated Outcome |
| :--- | :--- | :--- |
| Employee Registration Complete | **Core Employee Directory** | Creates active employee profile in `Personnel > Employees Master`. |
| Bank Details & Salary Confirmed | **Payroll Module** | Pre-populates salary structure, bank account, and payment method in `Payroll > Salaries`. |
| Shift Schedule Assigned | **Attendance Engine** | Configures daily roster, punch-in rules, and overtime threshold in `Attendance > Daily Logs`. |
| Biometric Machine ID Mapped | **Time & Attendance Devices** | Maps raw biometric punch logs to employee code automatically. |
| Assets & PPE Issued | **Asset Management** | Records issued items in `Assets > Assignments` with serial tracking. |
| Probation Setup Configured | **Performance Module** | Automatically schedules Probation Appraisal in `Performance > Cycles`. |

---
*End of Module 02 Manual: Employee Onboarding & Induction.*
