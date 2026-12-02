import { ACCOUNT_TYPES } from '../config/constants.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { hashPassword } from '../modules/auth/password.utils.js';
import { createPerson } from '../modules/people/people.service.js';
import { Person } from '../modules/people/person.model.js';
import { Role } from '../modules/roles/role.model.js';
import { User } from '../modules/users/user.model.js';
import { parseEgyptianNationalId } from '../shared/validators/egyptianNationalId.js';
import { normalizeEgyptianMobile } from '../shared/validators/egyptianPhone.js';

async function ensurePerson({ nationalId, name, nameEn, phone, email, city, line }) {
  const parsedNid = parseEgyptianNationalId(nationalId);
  if (!parsedNid.valid) {
    throw new Error(`Invalid demo National ID ${nationalId}: ${parsedNid.reasonCode}`);
  }

  let person = await Person.findOne({ nationalId: parsedNid.normalized });
  if (!person) {
    const phoneParsed = normalizeEgyptianMobile(phone);
    try {
      person = await createPerson({
        nationalId: parsedNid.normalized,
        name,
        nameEn,
        dateOfBirth: parsedNid.dateOfBirth,
        gender: parsedNid.gender,
        address: {
          governorateCode: parsedNid.governorateCode,
          city,
          line,
        },
        phone: phoneParsed.e164,
        email: email.toLowerCase(),
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      person = await Person.findOne({ nationalId: parsedNid.normalized });
    }
  }
  return person;
}

/**
 * Seeds clean, ready-to-use demo accounts for all 3 Capstone evaluation roles
 * (system_admin, operational branch staff, and citizen) with zero transactional records.
 */
export async function seedDemoAccounts() {
  const adminUsername = (process.env.SEED_ADMIN_USERNAME || 'admin').toLowerCase();
  const staffUsername = 'staff_demo';
  const citizenEmail = 'citizen.demo@dvld.gov.eg';

  const [adminUser, existingStaff, existingCitizen] = await Promise.all([
    User.findOne({ accountType: ACCOUNT_TYPES.STAFF, username: adminUsername }),
    User.findOne({ accountType: ACCOUNT_TYPES.STAFF, username: staffUsername }).lean(),
    User.findOne({ accountType: ACCOUNT_TYPES.CITIZEN, email: citizenEmail }).lean(),
  ]);

  // 1. Ensure seeded system_admin does not block evaluator login on mustChangePassword
  if (adminUser && adminUser.security?.mustChangePassword) {
    adminUser.security.mustChangePassword = false;
    await adminUser.save();
  }

  // 2. Ensure Demo Operations Staff account (branch_manager role covers all workflows)
  if (!existingStaff) {
    const branchManagerRole = await Role.findOne({ code: 'branch_manager' }).lean();
    if (!branchManagerRole) {
      throw new Error('branch_manager role must be seeded before creating demo staff account');
    }

    const staffPerson = await ensurePerson({
      nationalId: '29405100100112',
      name: { first: 'طارق', second: 'أحمد', third: 'محمود', last: 'الشريف' },
      nameEn: { first: 'Tarek', second: 'Ahmed', third: 'Mahmoud', last: 'ElSherif' },
      phone: '01000000002',
      email: 'staff.demo@dvld.gov.eg',
      city: 'القاهرة',
      line: 'وحدة مرور مدينة نصر — شباك العمليات',
    });

    const staffPassword = process.env.SEED_DEMO_STAFF_PASSWORD || 'DvldStaff#2026';
    try {
      await User.create({
        personId: staffPerson._id,
        accountType: ACCOUNT_TYPES.STAFF,
        username: staffUsername,
        email: 'staff.demo@dvld.gov.eg',
        passwordHash: await hashPassword(staffPassword),
        roles: [branchManagerRole._id],
        isActive: true,
        security: {
          tokenVersion: 1,
          mustChangePassword: false,
        },
      });
      logger.info({ username: staffUsername }, 'Seeded demo staff account');
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }

  // 3. Ensure Demo Citizen account (matches README demo National ID 30106150101215)
  if (!existingCitizen) {
    const citizenPerson = await ensurePerson({
      nationalId: '30106150101215',
      name: { first: 'كريم', second: 'محمود', third: 'فؤاد', last: 'علي' },
      nameEn: { first: 'Karim', second: 'Mahmoud', third: 'Fouad', last: 'Ali' },
      phone: '01012345678',
      email: citizenEmail,
      city: 'القاهرة',
      line: '12 شارع التحرير — الدقي',
    });

    const citizenPassword = process.env.SEED_DEMO_CITIZEN_PASSWORD || 'DvldCitizen#2026';
    try {
      await User.create({
        personId: citizenPerson._id,
        accountType: ACCOUNT_TYPES.CITIZEN,
        email: citizenEmail,
        passwordHash: await hashPassword(citizenPassword),
        isActive: true,
        security: {
          tokenVersion: 1,
          mustChangePassword: false,
        },
      });
      logger.info({ email: citizenEmail }, 'Seeded demo citizen account');
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('demoAccounts.seed.js');
if (isDirectRun) {
  connectDatabase()
    .then(() => seedDemoAccounts())
    .then(() => {
      logger.info('Demo accounts seed completed successfully');
      return disconnectDatabase();
    })
    .catch((err) => {
      logger.error({ err }, 'Demo accounts seed failed');
      process.exitCode = 1;
      return disconnectDatabase();
    });
}
