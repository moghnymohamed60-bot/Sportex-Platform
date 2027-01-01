import { FacilitiesService } from './admin/facilities.service';
import { OverviewService } from './admin/overview.service';
import { TeamsService } from './admin/teams.service';
import { AuthService } from './auth/auth.service';
import { OtpService } from './auth/otp.service';
import { SessionService } from './auth/session.service';
import { SignupService } from './auth/signup.service';
import { BookingsService } from './bookings/bookings.service';
import { Clock } from './clock';
import { AttendanceService } from './coach/attendance.service';
import { CoachContext } from './coach/coach-context';
import { PlanService } from './coach/plan.service';
import { PlayersService } from './coach/players.service';
import { ResultsService } from './coach/results.service';
import { type Config, paymobConfig } from './config';
import { Database } from './db/database';
import { ClamAvScanner, DemoScanner, type FileScanner } from './documents/file-scanner';
import { type EmailService, FileEmailService, SmtpEmailService } from './email/email.service';
import { FamilyService } from './family/family.service';
import { DoctorService } from './medical/doctor.service';
import { MedicalFilesService } from './medical/medical-files.service';
import { MedicalNotices } from './medical/medical-notices';
import { RecoveryService } from './medical/recovery.service';
import { AccountService } from './member/account.service';
import { ExportService } from './member/export.service';
import { HomeService } from './member/home.service';
import { MemberContext } from './member/member-context';
import { NewsService } from './member/news.service';
import { TrainingService } from './member/training.service';
import { MembershipService } from './membership/membership.service';
import { SwitchService } from './membership/switch.service';
import { NotifierService } from './notifications/notifier.service';
import { MockPaymentProvider } from './payments/mock.provider';
import type { PaymentProvider } from './payments/payment-provider';
import { PaymentsService } from './payments/payments.service';
import { EquipmentService } from './operations/equipment.service';
import { FinanceService } from './operations/finance.service';
import { MaintenanceService } from './operations/maintenance.service';
import { ReportsService } from './operations/reports.service';
import { ScheduleService } from './operations/schedule.service';
import { SeasonService } from './operations/season.service';
import { PaymobProvider } from './payments/paymob.provider';
import { SportsService } from './sports/sports.service';
import { createStorage } from './storage/create-storage';
import type { StorageService } from './storage/storage.service';
import { TripsService } from './trips/trips.service';
import { VisitorsService } from './visitors/visitors.service';

/** What the services need from outside. Tests replace these. */
export interface Outside {
  email: EmailService;
  storage: StorageService;
  scanner: FileScanner;
  provider: PaymentProvider;
}

/** Every service of the site, connected in one place. */
export function createServices(
  config: Config,
  prisma: Database['unscoped'],
  outside: Partial<Outside> = {},
  clockStart?: number,
) {
  const paymob = config.PAYMENT_PROVIDER === 'paymob' ? paymobConfig(config) : null;
  const email =
    outside.email ??
    (config.MAIL_DIR ? new FileEmailService(config.MAIL_DIR) : new SmtpEmailService(config));
  const storage = outside.storage ?? createStorage(config);
  const scanner =
    outside.scanner ??
    (config.CLAMAV_URL ? new ClamAvScanner(config.CLAMAV_URL) : new DemoScanner());
  const provider =
    outside.provider ??
    (paymob
      ? new PaymobProvider(paymob)
      : new MockPaymentProvider(config.APP_SECRET, config.APP_URL));

  const db = new Database(prisma);
  const clock = new Clock(config, clockStart);
  const sessions = new SessionService(db);
  const otp = new OtpService(db, email, config);
  const auth = new AuthService(db, sessions, email, otp, config);
  const signup = new SignupService(db, otp);

  const member = new MemberContext(db);
  const notifier = new NotifierService(db, clock);
  const news = new NewsService(db, clock);
  const home = new HomeService(member, news, storage, clock);
  const training = new TrainingService(member, clock);
  const payments = new PaymentsService(config, db, provider, member, clock);
  const bookings = new BookingsService(db, member, payments, notifier, clock);
  const trips = new TripsService(db, member, payments, notifier, clock);
  const membership = new MembershipService(db, member, payments, notifier, clock);
  payments.handle('BOOKING', bookings);
  payments.handle('TRIP', trips);
  payments.handle('RENEWAL', membership);
  const switches = new SwitchService(db, member, storage, scanner, notifier, clock);
  const sports = new SportsService(db, member, notifier, clock);
  const family = new FamilyService(member, notifier, clock);
  const visitors = new VisitorsService(config, db, member, notifier, clock);
  const medicalFiles = new MedicalFilesService(db, storage, scanner, clock);
  const account = new AccountService(
    db,
    member,
    news,
    storage,
    bookings,
    trips,
    visitors,
    switches,
    medicalFiles,
    auth,
    clock,
  );
  const exports = new ExportService(db, member, auth, clock);

  const coach = new CoachContext(db, clock);
  const plans = new PlanService(db, coach, notifier);
  const attendance = new AttendanceService(db, coach, notifier);
  const players = new PlayersService(db, coach, notifier);
  const results = new ResultsService(db, coach, notifier);

  const equipment = new EquipmentService(db, coach, notifier, clock);

  const notices = new MedicalNotices(db, notifier, clock);
  const doctor = new DoctorService(db, notices, medicalFiles, clock);
  const recovery = new RecoveryService(db, member, notices, clock);

  const reports = new ReportsService(db, notifier, clock);
  const finance = new FinanceService(db, clock);
  const schedule = new ScheduleService(db, notifier, clock);
  const seasons = new SeasonService(db, coach, notifier, clock);
  const maintenance = new MaintenanceService(db, bookings, clock);
  const teams = new TeamsService(db, notifier, clock);
  const overview = new OverviewService(db, reports, clock);
  const facilities = new FacilitiesService(db, trips, news, notifier, clock);

  return {
    config,
    db,
    clock,
    storage,
    sessions,
    auth,
    signup,
    news,
    home,
    training,
    account,
    exports,
    payments,
    bookings,
    trips,
    membership,
    switches,
    sports,
    family,
    visitors,
    plans,
    attendance,
    players,
    results,
    equipment,
    doctor,
    medicalFiles,
    recovery,
    reports,
    finance,
    schedule,
    seasons,
    maintenance,
    teams,
    overview,
    facilities,
  };
}

export type Services = ReturnType<typeof createServices>;
