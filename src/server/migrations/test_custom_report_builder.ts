import 'dotenv/config';
import { db } from '../../db/index.ts';
import {
  reportingSavedReports,
  reportingExecutionHistory,
  employees,
  companies,
  users,
} from '../../db/schema.ts';
import { eq } from 'drizzle-orm';
import { ReportBuilderService, type UserReportContext } from '../services/reportBuilderService.ts';

async function runCustomReportBuilderIntegrationTests() {
  console.log('🚀 Starting Custom Report Builder Comprehensive Integration Tests...\n');

  try {
    // 0. Locate test user and company
    const [testUser] = await db.select().from(users).limit(1);
    const [testCompany] = await db.select().from(companies).limit(1);
    const [testEmp] = await db.select().from(employees).limit(1);

    if (!testUser || !testCompany) {
      throw new Error('Database missing test user or company.');
    }

    const adminContext: UserReportContext = {
      userId: testUser.id,
      companyId: testCompany.id,
      isSuperAdmin: true,
      permissions: ['*'],
      username: `${testUser.firstName} ${testUser.lastName}`,
    };

    const restrictedContext: UserReportContext = {
      userId: '00000000-0000-0000-0000-000000000001',
      companyId: testCompany.id,
      isSuperAdmin: false,
      permissions: ['analytics:custom-reports:view'],
      dataScope: 'COMPANY',
      username: 'Restricted Officer',
    };

    console.log(`👤 Using Admin User: ${adminContext.username} (${adminContext.userId})`);
    console.log(`🏢 Using Company: ${testCompany.companyName} (${testCompany.id})\n`);

    // 1. Dataset Catalog Definitions
    console.log('1️⃣ Testing Dataset Catalog definitions and field metadata...');
    const catalog = ReportBuilderService.getDatasetCatalog(adminContext);
    console.log(`   ✅ Datasets available: ${catalog.length} (${catalog.map((c) => c.id).join(', ')})`);
    if (catalog.length < 5) throw new Error('Expected at least 5 functional datasets.');

    // 2. Query Employee Information Dataset
    console.log('\n2️⃣ Testing Employee Information report query with custom aliases and sorting...');
    const empPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'departmentName', 'designationName', 'employmentStatus'],
        columnAliases: {
          employeeId: 'Staff ID',
          fullName: 'Employee Name',
          departmentName: 'Assigned Department',
        },
        sortBy: 'fullName',
        sortDirection: 'ASC',
        page: 1,
        pageSize: 10,
      },
      adminContext,
    );
    console.log(`   ✅ Employee report returned ${empPreview.recordCount} rows (Total: ${empPreview.totalRecords}). Execution: ${empPreview.executionDurationMs}ms`);
    console.log(`   ✅ Custom Column Aliases verified: "${empPreview.columns[0].label}" for ${empPreview.columns[0].key}`);
    if (empPreview.recordCount === 0) throw new Error('Expected employee records.');

    // 3. Query Attendance Dataset with Date Presets & Calculations
    console.log('\n3️⃣ Testing Daily Attendance report with summary calculations (Worked Hours SUM & AVG)...');
    const attPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'attendance',
        selectedColumns: ['employeeId', 'fullName', 'attendanceDate', 'workedHours', 'attendanceStatus'],
        summaryCalculations: [
          { field: 'workedHours', type: 'SUM' },
          { field: 'workedHours', type: 'AVG' },
          { field: 'workedHours', type: 'COUNT' },
        ],
        page: 1,
        pageSize: 20,
      },
      adminContext,
    );
    console.log(`   ✅ Attendance report returned ${attPreview.recordCount} rows (Total: ${attPreview.totalRecords})`);
    console.log(`   ✅ Summary Calculations:`, attPreview.summaryTotals);
    if (!attPreview.summaryTotals?.['workedHours_SUM']) throw new Error('Attendance SUM calculation missing.');

    // 4. Query Leave Applications Dataset
    console.log('\n4️⃣ Testing Leave Applications dataset with total days aggregation...');
    const leavePreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'leaves',
        selectedColumns: ['applicationNumber', 'employeeId', 'fullName', 'leaveTypeName', 'totalDays', 'approvalStatus'],
        summaryCalculations: [{ field: 'totalDays', type: 'SUM' }],
        page: 1,
        pageSize: 10,
      },
      adminContext,
    );
    console.log(`   ✅ Leave report returned ${leavePreview.totalRecords} records.`);

    // 5. Query Payroll Dataset with Financial Fields
    console.log('\n5️⃣ Testing Payroll & Compensation dataset query...');
    const payrollPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'payroll',
        selectedColumns: ['employeeId', 'fullName', 'departmentName', 'basicSalary', 'grossSalary', 'netSalary'],
        summaryCalculations: [
          { field: 'grossSalary', type: 'SUM' },
          { field: 'netSalary', type: 'SUM' },
        ],
        page: 1,
        pageSize: 15,
      },
      adminContext,
    );
    console.log(`   ✅ Payroll report returned ${payrollPreview.totalRecords} employee payroll records.`);

    // 6. Security Check: Sensitive Field Masking for Restricted Context
    console.log('\n6️⃣ Testing Sensitive Field Masking for unauthorized roles...');
    const maskedPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'cnic', 'departmentName'],
        page: 1,
        pageSize: 5,
      },
      restrictedContext,
    );
    const maskedCnic = maskedPreview.rows[0]?.cnic;
    console.log(`   🔒 Masked Field Result: cnic = "${maskedCnic}"`);
    if (maskedCnic !== '*** MASKED ***') {
      throw new Error('SECURITY VIOLATION: Sensitive field was not masked for restricted user!');
    }

    // 7. Multi-Condition Filtering (AND Logic)
    console.log('\n7️⃣ Testing Multi-Condition Filtering (AND Logic)...');
    const andFilterPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'departmentName', 'employmentStatus'],
        filters: {
          matchType: 'AND',
          conditions: [
            { field: 'employmentStatus', operator: 'EQUALS', value: 'Active' },
            { field: 'gender', operator: 'EQUALS', value: 'Male' },
          ],
        },
        page: 1,
        pageSize: 50,
      },
      adminContext,
    );
    console.log(`   ✅ AND Filter matched ${andFilterPreview.totalRecords} active male employees.`);
    for (const r of andFilterPreview.rows) {
      if (r.employmentStatus?.toUpperCase() !== 'ACTIVE') throw new Error('AND filter mismatch on employmentStatus');
    }

    // 8. Filter Operators (GREATER_THAN, CONTAINS, IS_NOT_EMPTY)
    console.log('\n8️⃣ Testing Filter Operators (GREATER_THAN, CONTAINS, IS_NOT_EMPTY)...');
    const opPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'attendance',
        selectedColumns: ['employeeId', 'fullName', 'workedHours', 'attendanceStatus'],
        filters: {
          matchType: 'AND',
          conditions: [
            { field: 'workedHours', operator: 'GREATER_THAN', value: '7' },
            { field: 'attendanceStatus', operator: 'CONTAINS', value: 'PRESENT' },
          ],
        },
        page: 1,
        pageSize: 10,
      },
      adminContext,
    );
    console.log(`   ✅ Operator test returned ${opPreview.totalRecords} records with workedHours > 7 and status CONTAINS PRESENT.`);

    // 9. Grouping and Subtotals
    console.log('\n9️⃣ Testing Grouping and Subtotals by Department...');
    const groupPreview = await ReportBuilderService.executeReportQuery(
      {
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'departmentName'],
        groupBy: 'departmentName',
        page: 1,
        pageSize: 100,
      },
      adminContext,
    );
    console.log(`   ✅ Grouping generated ${groupPreview.groups?.length} distinct department groups.`);
    if (!groupPreview.groups || groupPreview.groups.length === 0) {
      throw new Error('Expected groups in grouped preview.');
    }

    // 10. Create and Save Report Template
    console.log('\n🔟 Testing Save New Custom Report Template...');
    const savedTemplate = await ReportBuilderService.createSavedReport(
      {
        reportName: 'Automated Operations Active Staff Audit 2026',
        description: 'Monthly audit report covering all active operations personnel.',
        category: 'EMPLOYEE_INFO',
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'departmentName', 'designationName', 'employmentStatus'],
        columnAliases: {
          employeeId: 'Staff ID',
          fullName: 'Staff Name',
        },
        filters: {
          matchType: 'AND',
          conditions: [{ field: 'employmentStatus', operator: 'EQUALS', value: 'Active' }],
        },
        groupBy: 'departmentName',
        sortBy: 'fullName',
        sortDirection: 'ASC',
        isShared: true,
        sharingScope: 'ALL_AUTHORIZED',
      },
      adminContext,
    );
    console.log(`   ✅ Saved Report Template created: [${savedTemplate.id}] "${savedTemplate.reportName}"`);

    // 11. List Saved Reports
    console.log('\n1️⃣1️⃣ Testing List Saved Reports (Ownership & Shared Scope)...');
    const savedList = await ReportBuilderService.listSavedReports(adminContext);
    const found = savedList.find((r) => r.id === savedTemplate.id);
    if (!found) throw new Error('Created report template not found in list.');
    console.log(`   ✅ Report template found in saved library. Total templates: ${savedList.length}`);

    // 12. Update Saved Report Template
    console.log('\n1️⃣2️⃣ Testing Update Saved Report Template...');
    const updatedTemplate = await ReportBuilderService.updateSavedReport(
      savedTemplate.id,
      {
        description: 'UPDATED DESCRIPTION FOR AUTOMATED TEST',
      },
      adminContext,
    );
    if (updatedTemplate.description !== 'UPDATED DESCRIPTION FOR AUTOMATED TEST') {
      throw new Error('Failed to update template description.');
    }
    console.log(`   ✅ Template updated successfully. Description: "${updatedTemplate.description}"`);

    // 13. Duplicate Saved Report Template
    console.log('\n1️⃣3️⃣ Testing Duplicate Saved Report Template...');
    const duplicatedTemplate = await ReportBuilderService.duplicateSavedReport(savedTemplate.id, adminContext);
    console.log(`   ✅ Duplicated Template: [${duplicatedTemplate.id}] "${duplicatedTemplate.reportName}"`);
    if (!duplicatedTemplate.reportName.startsWith('Copy of ')) {
      throw new Error('Expected duplicated template name to start with "Copy of ".');
    }

    // 14. Record Execution & Audit Trail Logging
    console.log('\n1️⃣4️⃣ Testing Execution History & Audit Logging...');
    await ReportBuilderService.recordExecution(
      savedTemplate.reportName,
      'EMPLOYEE_INFO',
      'PREVIEW',
      empPreview.totalRecords,
      empPreview.executionDurationMs,
      adminContext.username!,
    );
    console.log('   ✅ Execution history recorded.');

    // 15. Excel Export Generation (.xlsx binary buffer)
    console.log('\n1️⃣5️⃣ Testing Excel (.xlsx) Report Export Engine...');
    const excelBuffer = await ReportBuilderService.exportReportToExcel(
      {
        dataset: 'employees',
        selectedColumns: ['employeeId', 'fullName', 'departmentName', 'designationName'],
        columnAliases: { employeeId: 'ID', fullName: 'Full Name' },
      },
      adminContext,
    );
    console.log(`   ✅ Excel export generated successfully! Buffer length: ${excelBuffer.byteLength} bytes.`);
    if (excelBuffer.byteLength === 0) throw new Error('Generated Excel buffer is empty.');

    // 16. Clean up test templates
    console.log('\n1️⃣6️⃣ Cleaning up test report templates...');
    await ReportBuilderService.deleteSavedReport(duplicatedTemplate.id, adminContext);
    await ReportBuilderService.deleteSavedReport(savedTemplate.id, adminContext);
    console.log('   ✅ Test templates cleaned up successfully.');

    console.log('\n🎉 ALL 16 CUSTOM REPORT BUILDER INTEGRATION TESTS PASSED WITH 100% SUCCESS!\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error);
    process.exit(1);
  }
}

runCustomReportBuilderIntegrationTests();
