import { db } from '../../db/index.ts';
import { reportingSavedReports, users, companies } from '../../db/schema.ts';
import { eq, ilike } from 'drizzle-orm';

async function seedEmployeeDossierReport() {
  console.log('Seeding "Employee Dossier & Complete Profile Report" template...');

  // 1. Resolve Super Admin user ID
  let adminUserId = '81f8a4e3-5588-4d39-8c32-317c062dd258';
  const [adminUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, 'zaheer.hrd@gmail.com'))
    .limit(1);

  if (adminUser) {
    adminUserId = adminUser.id;
  }

  // 2. Resolve default company ID (Continental Plastic Industries)
  const [defaultCompany] = await db.select({ id: companies.id }).from(companies).limit(1);

  const reportName = 'Employee Dossier & Complete Profile Report';
  const description =
    'Comprehensive single-source-of-truth employee dossier encompassing personal demographics, organizational placement, grade & cost centre, reporting manager, identity documents (CNIC, NTN, EOBI, PESSI), residential addresses, emergency contacts, and banking disbursement credentials.';

  const selectedColumns = [
    'srNo',
    'employeeId',
    'fullName',
    'fatherName',
    'gender',
    'maritalStatus',
    'dateOfBirth',
    'bloodGroup',
    'religion',
    'nationality',
    'companyName',
    'locationName',
    'departmentName',
    'sectionName',
    'designationName',
    'positionTitle',
    'gradeName',
    'costCentreName',
    'shiftName',
    'reportingManager',
    'employmentType',
    'employmentStatus',
    'confirmationStatus',
    'isOvertimeEligible',
    'joiningDate',
    'confirmationDate',
    'cnic',
    'cnicVerificationStatus',
    'ntn',
    'eobiNumber',
    'eobiStatus',
    'pessiNumber',
    'pessiStatus',
    'officialEmail',
    'personalEmail',
    'mobileNumber',
    'alternateMobileNumber',
    'currentAddress',
    'permanentAddress',
    'emergencyContact',
    'salaryPaymentMethod',
    'bankName',
    'bankAccountTitle',
    'bankAccountNumber',
    'iban',
    'webInAllowed',
    'webOutAllowed',
    'mobileInAllowed',
    'attendanceMachineId',
  ];

  const columnAliases: Record<string, string> = {
    srNo: 'Sr. No.',
    employeeId: 'Employee Code',
    fullName: 'Full Name',
    fatherName: 'Father Name',
    gender: 'Gender',
    maritalStatus: 'Marital Status',
    dateOfBirth: 'Date of Birth',
    bloodGroup: 'Blood Group',
    religion: 'Religion',
    nationality: 'Nationality',
    companyName: 'Company Name',
    locationName: 'Plant / Location',
    departmentName: 'Department',
    sectionName: 'Section',
    designationName: 'Designation',
    positionTitle: 'Position Slot',
    gradeName: 'Grade / Level',
    costCentreName: 'Cost Centre',
    shiftName: 'Assigned Shift',
    reportingManager: 'Reporting Line Manager',
    employmentType: 'Employment Type',
    employmentStatus: 'Employment Status',
    confirmationStatus: 'Confirmation Status',
    isOvertimeEligible: 'Overtime Entitled',
    joiningDate: 'Joining Date',
    confirmationDate: 'Confirmation Date',
    cnic: 'CNIC / National ID',
    cnicVerificationStatus: 'CNIC Verification',
    ntn: 'NTN / Tax Number',
    eobiNumber: 'EOBI Registration #',
    eobiStatus: 'EOBI Status',
    pessiNumber: 'PESSI Registration #',
    pessiStatus: 'PESSI Status',
    officialEmail: 'Official Email',
    personalEmail: 'Personal Email',
    mobileNumber: 'Mobile Number',
    alternateMobileNumber: 'Alternate Mobile',
    currentAddress: 'Current Residential Address',
    permanentAddress: 'Permanent Address',
    emergencyContact: 'Emergency Contact (Primary)',
    salaryPaymentMethod: 'Disbursement Method',
    bankName: 'Disbursement Bank',
    bankAccountTitle: 'Account Title',
    bankAccountNumber: 'Account Number',
    iban: 'Bank IBAN',
    webInAllowed: 'Web Check-In Allowed',
    webOutAllowed: 'Web Check-Out Allowed',
    mobileInAllowed: 'Mobile GPS Punch Allowed',
    attendanceMachineId: 'Biometric Machine ID',
  };

  // 3. Check if already exists, update or insert
  const existing = await db
    .select()
    .from(reportingSavedReports)
    .where(ilike(reportingSavedReports.reportName, '%Employee Dossier%'))
    .limit(1);

  if (existing.length > 0) {
    const reportId = existing[0].id;
    console.log(`Found existing dossier report ${reportId}. Updating...`);
    await db
      .update(reportingSavedReports)
      .set({
        reportName,
        description,
        category: 'EMPLOYEE_INFO',
        dataset: 'employees',
        selectedColumns,
        columnAliases,
        columnOrder: selectedColumns,
        filters: { matchType: 'AND', conditions: [] },
        dateRangeConfig: { preset: 'ALL' },
        isShared: true,
        sharingScope: 'ALL_AUTHORIZED',
        updatedAt: new Date(),
        updatedBy: adminUserId,
      } as any)
      .where(eq(reportingSavedReports.id, reportId));

    console.log(`Updated successfully: ${reportName} (ID: ${reportId})`);
  } else {
    console.log('Inserting new dossier report record...');
    const [inserted] = await db
      .insert(reportingSavedReports)
      .values({
        companyId: defaultCompany?.id || null,
        reportName,
        description,
        category: 'EMPLOYEE_INFO',
        dataset: 'employees',
        selectedColumns,
        columnAliases,
        columnOrder: selectedColumns,
        filters: { matchType: 'AND', conditions: [] },
        dateRangeConfig: { preset: 'ALL' },
        isShared: true,
        sharingScope: 'ALL_AUTHORIZED',
        createdBy: adminUserId,
      })
      .returning();

    console.log(`Inserted successfully: ${inserted.reportName} (ID: ${inserted.id})`);
  }

  process.exit(0);
}

seedEmployeeDossierReport().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
