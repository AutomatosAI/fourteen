// The eight workouts that come with the app (PRD-002 US-204): real, safe, beginner-friendly
// sessions, each held to the contract's workout schema by a test (__tests__/starters.test.ts),
// passed by the safety gate, and free of calories and body talk (R9). Data only: each with the
// kind of check-in it is, for the finish (src/workouts/finish.ts).

import type { CheckInType } from '../../today/schemas';
import type { Move, Workout } from '../content';

export type StarterWorkout = Readonly<{ id: string; type: CheckInType; content: Workout }>;

const reps = (name: string, count: number, rest: number, note: string | null = null): Move => ({
  name,
  reps: count,
  seconds: null,
  rest,
  note,
});

const timed = (name: string, seconds: number, rest: number, note: string | null = null): Move => ({
  name,
  reps: null,
  seconds,
  rest,
  note,
});

const STRETCH_HAMSTRING = timed('Hamstring stretch', 30, 0, 'Each leg. Ease in, no bouncing.');
const STRETCH_QUAD = timed('Quad stretch', 30, 0, 'Each leg. Hold a wall for balance.');
const STRETCH_CHEST = timed('Chest stretch', 30, 0, 'Forearm on a door frame, turn away gently.');
const CHILDS_POSE = timed('Child’s pose', 45, 0, 'Let your breathing slow right down.');
const SQUATS_WARM = reps('Bodyweight squats', 10, 0, 'Slow, to a depth that feels comfortable.');
const ARM_CIRCLES = timed('Arm circles', 30, 0, 'Small to big, then the other way.');

const BODYWEIGHT_20: Workout = {
  kind: 'workout',
  title: 'Twenty minutes, no kit',
  minutes: 20,
  kit: ['a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        timed('March on the spot', 60, 0, 'Swing your arms and breathe easy.'),
        ARM_CIRCLES,
        SQUATS_WARM,
        reps('Inchworm walk-outs', 5, 30, 'Bend your knees as much as you need.'),
      ],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [
        reps('Squats', 12, 20, 'Push through your heels.'),
        reps('Press-ups', 8, 20, 'Knees down is fine.'),
        reps('Reverse lunges', 8, 20, 'Eight each leg. Hold a wall if you need to.'),
        reps('Glute bridge', 12, 20, 'Squeeze at the top, lower slowly.'),
        timed('Plank', 30, 60, 'Knees down is fine. Keep breathing.'),
      ],
    },
    { part: 'cool_down', rounds: 1, moves: [STRETCH_HAMSTRING, STRETCH_QUAD, CHILDS_POSE] },
  ],
};

const BODYWEIGHT_10: Workout = {
  kind: 'workout',
  title: 'Ten minutes, anywhere',
  minutes: 10,
  kit: [],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [timed('March on the spot', 45, 0), timed('Arm swings', 30, 0, 'Loose and easy.')],
    },
    {
      part: 'main',
      rounds: 2,
      moves: [
        timed('Squats', 30, 15, 'Steady pace. Good form before speed.'),
        timed('Incline press-ups', 30, 15, 'Hands on a table or a wall to make it easier.'),
        timed('Alternating lunges', 30, 15, 'Short steps are fine.'),
        timed('Mountain climbers', 30, 15, 'Slow it down if your wrists need it.'),
        timed('Plank', 20, 30, 'Knees down is fine.'),
      ],
    },
    {
      part: 'cool_down',
      rounds: 1,
      moves: [
        timed('Forward fold', 30, 0, 'Soft knees, let your head hang.'),
        timed('Chest opener', 30, 0, 'Hands clasped behind you, lift gently.'),
      ],
    },
  ],
};

const DUMBBELLS_30: Workout = {
  kind: 'workout',
  title: 'Dumbbells, thirty minutes',
  minutes: 30,
  kit: ['a pair of dumbbells', 'a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        timed('Brisk march', 60, 0),
        SQUATS_WARM,
        ARM_CIRCLES,
        reps('Hip hinges', 10, 0, 'Hands on hips, push them back, back flat.'),
      ],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [
        reps('Goblet squat', 10, 30, 'Hold one dumbbell at your chest.'),
        reps('Dumbbell row', 10, 30, 'Each arm. Back flat, pull to your hip.'),
        reps('Romanian deadlift', 10, 30, 'Soft knees, hinge at the hips, back flat.'),
        reps('Floor press', 10, 30, 'On your back. Press up, lower slowly.'),
        reps('Reverse lunge', 8, 30, 'Each leg, dumbbells at your sides.'),
        reps('Shoulder press', 8, 60, 'Seated or standing. Ribs down.'),
      ],
    },
    { part: 'cool_down', rounds: 1, moves: [STRETCH_HAMSTRING, STRETCH_CHEST, CHILDS_POSE] },
  ],
};

const LEGS_AND_CORE: Workout = {
  kind: 'workout',
  title: 'Legs and core',
  minutes: 25,
  kit: ['a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        reps('Leg swings', 20, 0, 'Ten each leg, holding a wall.'),
        SQUATS_WARM,
        reps('Glute bridge', 10, 0),
      ],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [
        reps('Split squat', 10, 20, 'Each leg. The back knee drops gently.'),
        timed('Wall sit', 30, 20, 'Thighs as near level as feels right.'),
        reps('Calf raises', 15, 20, 'Up slowly, down slower.'),
        reps('Dead bug', 10, 20, 'Each side. Keep your lower back down.'),
        timed('Side plank', 20, 20, 'Each side. Knees down is fine.'),
        reps('Bird dog', 8, 45, 'Each side. Move slowly.'),
      ],
    },
    {
      part: 'cool_down',
      rounds: 1,
      moves: [
        timed('Figure-four stretch', 30, 0, 'Each side, lying on your back.'),
        STRETCH_QUAD,
        timed('Cat-cow', 45, 0, 'Slowly, with your breath.'),
      ],
    },
  ],
};

const WALK_RUN: Workout = {
  kind: 'workout',
  title: 'Walk-run intervals',
  minutes: 30,
  kit: ['running shoes'],
  parts: [
    { part: 'warm_up', rounds: 1, moves: [timed('Brisk walk', 300, 0, 'Easy pace to start.')] },
    {
      part: 'main',
      rounds: 6,
      moves: [
        timed('Run', 60, 0, 'An easy run: you could still talk.'),
        timed('Walk', 120, 0, 'A brisk walk while you get your breath back.'),
      ],
    },
    {
      part: 'cool_down',
      rounds: 1,
      moves: [
        timed('Easy walk', 300, 0, 'Let your breathing settle.'),
        timed('Calf stretch', 30, 0, 'Each leg, hands on a wall.'),
      ],
    },
  ],
};

const MOBILITY_15: Workout = {
  kind: 'workout',
  title: 'Mobility, fifteen minutes',
  minutes: 15,
  kit: ['a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        timed('Neck rolls', 30, 0, 'Slow half circles, chin to chest.'),
        timed('Shoulder rolls', 30, 0),
        timed('March on the spot', 60, 0),
      ],
    },
    {
      part: 'main',
      rounds: 2,
      moves: [
        timed('Cat-cow', 45, 0, 'Slowly, with your breath.'),
        timed('Thread the needle', 30, 0, 'Each side.'),
        timed('World’s greatest stretch', 30, 0, 'Each side. Lunge, hand down, reach up.'),
        timed('Hip flexor stretch', 30, 0, 'Each side. Tuck your hips under.'),
        timed('Open book', 30, 0, 'Lying on your side, open your top arm like a book.'),
        timed('Deep squat hold', 30, 0, 'Hold something for balance if you need to.'),
        CHILDS_POSE,
      ],
    },
    {
      part: 'cool_down',
      rounds: 1,
      moves: [
        timed('Box breathing', 120, 0, 'In for four, hold for four, out for four, hold for four.'),
        timed('Lying twist', 60, 0, 'Thirty seconds each side.'),
      ],
    },
  ],
};

const BAND_20: Workout = {
  kind: 'workout',
  title: 'Band workout, twenty minutes',
  minutes: 20,
  kit: ['a resistance band', 'a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        reps('Band pull-aparts', 12, 0, 'Light tension, arms straight.'),
        SQUATS_WARM,
        ARM_CIRCLES,
      ],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [
        reps('Banded squat', 12, 20, 'Band under your feet, ends at your shoulders.'),
        reps('Band row', 12, 20, 'Band round your feet. Squeeze your shoulder blades.'),
        reps('Banded glute bridge', 12, 20, 'Band just above your knees.'),
        reps('Band chest press', 10, 20, 'Band round your back, press forward.'),
        reps('Side steps', 10, 20, 'Each way. Band above your knees, stay low.'),
        reps('Pallof press', 8, 45, 'Each side. Stand tall and resist the twist.'),
      ],
    },
    { part: 'cool_down', rounds: 1, moves: [STRETCH_CHEST, STRETCH_HAMSTRING, CHILDS_POSE] },
  ],
};

const GYM_BASICS: Workout = {
  kind: 'workout',
  title: 'Gym basics',
  minutes: 45,
  kit: ['gym machines', 'dumbbells'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [
        timed('Bike or cross-trainer', 300, 0, 'An easy pace, getting warm.'),
        SQUATS_WARM,
        ARM_CIRCLES,
      ],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [
        reps('Leg press', 10, 60, 'Pick a load you could lift 12 times.'),
        reps('Lat pulldown', 10, 60, 'Pull to your upper chest, let it up under control.'),
        reps('Dumbbell bench press', 10, 60, 'Feet flat, lower slowly.'),
        reps('Seated cable row', 10, 60, 'Sit tall, squeeze your shoulder blades.'),
        timed('Farmer’s carry', 40, 60, 'Walk tall with a dumbbell in each hand.'),
        timed('Plank', 30, 60, 'Knees down is fine.'),
      ],
    },
    {
      part: 'cool_down',
      rounds: 1,
      moves: [timed('Easy walk', 120, 0), STRETCH_HAMSTRING, STRETCH_CHEST],
    },
  ],
};

export const STARTER_WORKOUTS: readonly StarterWorkout[] = Object.freeze([
  { id: 'app-bodyweight-20', type: 'strength', content: BODYWEIGHT_20 },
  { id: 'app-bodyweight-10', type: 'hiit', content: BODYWEIGHT_10 },
  { id: 'app-dumbbells-30', type: 'strength', content: DUMBBELLS_30 },
  { id: 'app-legs-and-core', type: 'strength', content: LEGS_AND_CORE },
  { id: 'app-walk-run', type: 'run', content: WALK_RUN },
  { id: 'app-mobility-15', type: 'yoga', content: MOBILITY_15 },
  { id: 'app-band-20', type: 'strength', content: BAND_20 },
  { id: 'app-gym-basics', type: 'strength', content: GYM_BASICS },
]);
