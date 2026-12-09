# Git Sync and Version Control Rules

## Repository Details
- **Remote Origin URL**: `https://github.com/packagingindustryhr-spec/ZIHRMS`
- **Primary Branch**: `main`

## Mandatory Operational Rules

### 1. Pre-Task Workflow (Fetch Latest Version)
- **BEFORE** initiating any customization, feature implementation, refactoring, or bug fix:
  - Check `git status` and ensure the remote points to `https://github.com/packagingindustryhr-spec/ZIHRMS`.
  - Always pull the latest changes from GitHub: `git pull origin main`.
  - Never proceed with code modifications on a stale or desynchronized branch.

### 2. Post-Task Workflow (Commit & Push to Main)
- **AFTER** successfully implementing, testing, and verifying any requested change or task:
  - Run build verification (`npm run build`) to ensure zero compile or runtime syntax regressions.
  - Stage all tracked and new source files (`git add -A`).
  - Commit with a clear, descriptive message summarizing the changes (`git commit -m "..."`).
  - Push directly to the main branch: `git push origin main`.
  - Report the commit hash and push confirmation in the final response to the user.

### 3. Mandatory RBAC & Permissions Matrix Registration Rule
- **WHENEVER** any new menu, screen, master catalog, view, or customization is added to HRMS:
  - **Register in RBAC Catalog**: Add the screen definition to `src/utils/rbacCatalog.ts` under its corresponding module (e.g., `org`, `personnel`, `payroll`, `attendance`, etc.) with accurate `key`, `label`, `iconName`, and `description`.
  - **Register Icon**: Ensure the corresponding Lucide icon is imported and mapped in `src/components/org/RbacIcon.tsx`.
  - **Wire Permission Rules**: Add the view mapping into `src/utils/rbacRules.ts` (`canUserAccessView` / module view maps) so authorization checks resolve correctly.
  - **Sync Database Permissions**: Ensure the granular CRUD permissions (`<module>:<menu>:view`, `<module>:<menu>:create`, `<module>:<menu>:edit`, `<module>:<menu>:delete`) are inserted into the PostgreSQL `permissions` table and automatically granted to administrative roles (`SUPER_ADMIN`, `SYS_ADMIN`), making them immediately visible and assignable to any user or role in the **Role & Permissions Matrix** (`RolesPermissionsMaster.tsx`).
