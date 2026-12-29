// Bump when statements are added. Every statement must be safe to run again.
export const SCHEMA_VERSION = 2;
const id = "id serial primary key";
const owner = "user_id int not null references users(id) on delete cascade";
const at = "created_at timestamptz not null default now()";

export const SCHEMA = [
  `create table if not exists meta (id int primary key, version int not null)`,
  `create table if not exists settings (id int primary key, timezone text not null default 'America/Los_Angeles',
     address text not null default '', phone text not null default '', email text not null default '', hours jsonb not null)`,
  `create table if not exists users (${id}, email text not null unique, name text not null, password_hash text not null,
     role text not null default 'member' check (role in ('member','trainer','admin')),
     status text not null default 'active' check (status in ('active','disabled')),
     plan text not null default 'Basic', billing text not null default 'month', paid_until date,
     age int not null default 30, height numeric not null default 68, weight numeric not null default 165,
     goal text not null default 'maintenance', phone text not null default '', ${at})`,
  `create table if not exists sessions (token_hash text primary key, ${owner}, expires_at timestamptz not null)`,
  `create table if not exists rate_limits (key text primary key, count int not null, reset_at timestamptz not null)`,
  `create table if not exists coaches (${id}, user_id int unique references users(id) on delete set null,
     name text not null, title text not null default '', bio text not null default '', certs text not null default '',
     photo text not null default '', start_hour int not null default 9, end_hour int not null default 17,
     active boolean not null default true)`,
  `create table if not exists classes (${id}, name text not null, blurb text not null default '', level text not null default 'All levels',
     mins int not null default 45, capacity int not null default 12, photo text not null default '', active boolean not null default true)`,
  `create table if not exists slots (${id}, class_id int not null references classes(id) on delete cascade,
     coach_id int references coaches(id) on delete set null, weekday int not null, time text not null,
     unique (class_id, weekday, time))`,
  `create table if not exists cancellations (slot_id int not null references slots(id) on delete cascade, day date not null,
     reason text not null default '', primary key (slot_id, day))`,
  `create table if not exists bookings (${id}, ${owner}, slot_id int not null references slots(id) on delete cascade,
     day date not null, starts_at timestamptz not null,
     status text not null default 'booked' check (status in ('booked','waitlist','cancelled')), attended boolean, ${at})`,
  `create unique index if not exists bookings_one on bookings(user_id, slot_id, day) where status <> 'cancelled'`,
  `create index if not exists bookings_session on bookings(slot_id, day)`,
  `create table if not exists pt_bookings (${id}, ${owner}, coach_id int not null references coaches(id) on delete cascade,
     starts_at timestamptz not null, notes text not null default '',
     status text not null default 'booked' check (status in ('booked','cancelled')), ${at})`,
  `create unique index if not exists pt_one on pt_bookings(coach_id, starts_at) where status = 'booked'`,
  `create table if not exists plans (${id}, ${owner}, author_id int references users(id) on delete set null,
     name text not null, note text not null default '', moves jsonb not null, ${at})`,
  `create table if not exists workouts (${id}, ${owner}, name text not null, calories int not null default 0,
     reps int not null default 0, seconds int not null default 0, notes text not null default '', ${at})`,
  `create index if not exists workouts_user on workouts(user_id, created_at)`,
  `create table if not exists lifts (${id}, ${owner}, lift text not null, weight numeric not null, reps int not null, ${at})`,
  `create table if not exists meals (${id}, ${owner}, day date not null, name text not null, kcal int not null,
     protein int not null default 0, ${at})`,
  `create table if not exists daily (${owner}, day date not null, water numeric not null default 0,
     steps int not null default 0, heart_rate int not null default 0, primary key (user_id, day))`,
  `create table if not exists measurements (${id}, ${owner}, day date not null, weight numeric not null,
     fat numeric not null, muscle numeric not null, ${at})`,
  `create table if not exists goals (user_id int primary key references users(id) on delete cascade,
     weight numeric not null, fat numeric not null)`,
  `create table if not exists equipment (${id}, name text not null unique, total int not null)`,
  `create table if not exists reservations (equipment_id int not null references equipment(id) on delete cascade,
     ${owner}, day date not null, primary key (equipment_id, user_id, day))`,
  `create table if not exists posts (${id}, ${owner}, kind text not null default 'win', body text not null, ${at})`,
  `create table if not exists likes (post_id int not null references posts(id) on delete cascade, ${owner}, primary key (post_id, user_id))`,
  `create table if not exists comments (${id}, post_id int not null references posts(id) on delete cascade, ${owner}, body text not null, ${at})`,
  `create table if not exists challenges (${id}, name text not null unique, days int not null)`,
  `create table if not exists members_in (challenge_id int not null references challenges(id) on delete cascade, ${owner}, primary key (challenge_id, user_id))`,
  `create table if not exists checkins (challenge_id int not null references challenges(id) on delete cascade, ${owner}, day date not null, primary key (challenge_id, user_id, day))`,
  `create table if not exists messages (${id}, user_id int references users(id) on delete set null, name text not null, email text not null,
     subject text not null, body text not null, status text not null default 'new', reply text not null default '', ${at})`,
  `create table if not exists notifications (${id}, ${owner}, body text not null, link text not null default '',
     read boolean not null default false, ${at})`,
  `create table if not exists payments (${id}, ${owner}, amount numeric not null, method text not null, paid_until date not null,
     recorded_by int references users(id) on delete set null, ${at})`,
  // Version 2: front desk, set-by-set training log and membership pauses.
  `create table if not exists passes (user_id int primary key references users(id) on delete cascade, code text not null unique)`,
  `create table if not exists visits (${id}, ${owner}, entered_at timestamptz not null default now(), left_at timestamptz,
     checked_by int references users(id) on delete set null)`,
  `create index if not exists visits_user on visits(user_id, entered_at)`,
  `create index if not exists visits_time on visits(entered_at)`,
  `create table if not exists routines (${id}, ${owner}, name text not null, moves jsonb not null, ${at})`,
  `create table if not exists set_logs (${id}, ${owner}, workout_id int not null references workouts(id) on delete cascade,
     exercise text not null, set_no int not null, weight numeric not null, reps int not null, ${at})`,
  `create index if not exists set_logs_user on set_logs(user_id, exercise, created_at)`,
  `create table if not exists freezes (${id}, ${owner}, from_day date not null, to_day date not null, days int not null, ${at})`,
];

export const PHOTOS = {
  strength: "1558611848-73f7eb4001a1", ropes: "1599058917212-d750089bc07e", floor: "1544367567-0f2fcb009e0b",
};

// The gym's starting timetable. Admins edit or remove all of it from the admin screens.
export async function seed(q) {
  const hours = [["Monday to Friday", "5:00 am to 11:00 pm"], ["Saturday", "6:00 am to 10:00 pm"], ["Sunday", "7:00 am to 8:00 pm"], ["Holidays", "Elite members only"]];
  await q("insert into settings (id, hours) values (1, $1) on conflict do nothing", [JSON.stringify(hours)]);
  const coach = async (name, title, photo, from, to) =>
    (await q("insert into coaches (name, title, photo, start_hour, end_hour) values ($1,$2,$3,$4,$5) returning id", [name, title, photo, from, to]))[0].id;
  const john = await coach("John Smith", "Strength and conditioning", "", 9, 17);
  const sarah = await coach("Sarah Johnson", "Yoga and Pilates", "", 8, 14);
  const mike = await coach("Mike Torres", "HIIT and cardio", "", 11, 19);
  const klass = async (name, blurb, level, mins, cap, photo, coachId, days, time) => {
    const [c] = await q("insert into classes (name, blurb, level, mins, capacity, photo) values ($1,$2,$3,$4,$5,$6) returning id", [name, blurb, level, mins, cap, photo]);
    for (const d of days) await q("insert into slots (class_id, coach_id, weekday, time) values ($1,$2,$3,$4)", [c.id, coachId, d, time]);
  };
  await klass("Strength Training", "Compound lifts and progressive overload", "High", 60, 15, PHOTOS.strength, john, [1, 3, 5], "18:00");
  await klass("Yoga Flow", "Mobility, balance and breathing", "Low", 45, 20, PHOTOS.floor, sarah, [2, 4, 6], "08:00");
  await klass("HIIT Cardio", "Short intervals that raise your work capacity", "Very high", 30, 12, PHOTOS.ropes, mike, [1, 2, 4, 6], "19:00");
  for (const [n, t] of [["Treadmill", 3], ["Bench press", 2], ["Dumbbell set", 5], ["Squat rack", 2]]) await q("insert into equipment (name, total) values ($1,$2)", [n, t]);
  for (const [n, d] of [["30-day squat challenge", 30], ["10,000 steps a day", 30], ["Hydration week", 7]]) await q("insert into challenges (name, days) values ($1,$2)", [n, d]);
}
