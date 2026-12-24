// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_cardio.sql';
import m0002 from './0002_nutrition_goal_sync.sql';
import m0003 from './0003_photo_analysis.sql';
import m0004 from './0004_question.sql';
import m0005 from './0005_photo_draft.sql';
import m0006 from './0006_photo_items.sql';
import m0007 from './0007_carbs_fat.sql';
import m0008 from './0008_optional_routine_and_goal.sql';
import m0009 from './0009_meal_suggestions.sql';
import m0010 from './0010_food_estimate.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010
    }
  }
  