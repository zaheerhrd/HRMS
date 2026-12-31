import { db } from '../../db/index.ts';
import { permissions, roles, rolePermissions } from '../../db/schema.ts';
import { eq, inArray } from 'drizzle-orm';

export async function syncQuizPermissions() {
  console.log('--- Syncing Training Quizzes Permissions ---');

  const quizPermissions = [
    {
      module: 'training',
      permissionCode: 'training:quizzes:view',
      permissionName: 'View Training Quizzes & Results',
      description: 'Access training quizzes directory, participant attempts, pass/fail results, and question banks',
    },
    {
      module: 'training',
      permissionCode: 'training:quizzes:create',
      permissionName: 'Create & Draft Quizzes',
      description: 'Create draft quizzes, link to training programs, add questions, and set scoring rules',
    },
    {
      module: 'training',
      permissionCode: 'training:quizzes:edit',
      permissionName: 'Edit Quizzes & Question Bank',
      description: 'Modify draft quizzes, configure question bank, reorder questions, and adjust passing marks',
    },
    {
      module: 'training',
      permissionCode: 'training:quizzes:publish',
      permissionName: 'Publish & Assign Quizzes',
      description: 'Publish quizzes, schedule deadlines, and dispatch assignments to target employee groups',
    },
    {
      module: 'training',
      permissionCode: 'training:quizzes:evaluate',
      permissionName: 'Grade & Evaluate Quiz Attempts',
      description: 'Manually evaluate short and descriptive answers, award partial marks, and provide trainer feedback',
    },
    {
      module: 'training',
      permissionCode: 'training:quizzes:export',
      permissionName: 'Export Quiz Analytics & Reports',
      description: 'Export quiz-wise results, question breakdowns, and employee assessment transcripts to Excel/PDF',
    },
  ];

  const insertedPermIds: string[] = [];

  for (const p of quizPermissions) {
    const [existing] = await db
      .select()
      .from(permissions)
      .where(eq(permissions.permissionCode, p.permissionCode));

    if (existing) {
      await db
        .update(permissions)
        .set({
          permissionName: p.permissionName,
          description: p.description,
          module: p.module,
        })
        .where(eq(permissions.id, existing.id));
      insertedPermIds.push(existing.id);
      console.log(`Updated permission: ${p.permissionCode}`);
    } else {
      const [newPerm] = await db
        .insert(permissions)
        .values({
          module: p.module,
          permissionCode: p.permissionCode,
          permissionName: p.permissionName,
          description: p.description,
        })
        .returning();
      insertedPermIds.push(newPerm.id);
      console.log(`Inserted permission: ${p.permissionCode}`);
    }
  }

  // Grant to administrative, HR, and managerial/trainer roles
  const targetRoles = [
    'SUPER_ADMIN',
    'SYS_ADMIN',
    'HR_ADMIN',
    'HR_MANAGER',
    'TRAINER',
    'HOD',
    'MANAGER',
    'LINE_MANAGER',
    'PLANT_HEAD',
  ];

  const dbRoles = await db
    .select()
    .from(roles)
    .where(inArray(roles.roleCode, targetRoles));

  for (const r of dbRoles) {
    for (const permId of insertedPermIds) {
      const existingRp = await db
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, r.id));

      const alreadyAssigned = existingRp.some((item) => item.permissionId === permId);
      if (!alreadyAssigned) {
        await db.insert(rolePermissions).values({
          roleId: r.id,
          permissionId: permId,
        });
        console.log(`Assigned permission ${permId} to role ${r.roleCode}`);
      }
    }
  }

  console.log('--- Successfully synced Training Quizzes Permissions ---');
}

if (process.argv[1]?.endsWith('sync_quiz_permissions.ts')) {
  syncQuizPermissions()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to sync quiz permissions:', err);
      process.exit(1);
    });
}
