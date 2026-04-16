import { sql } from "drizzle-orm";
import { 
  pgTable, 
  text, 
  varchar, 
  serial, 
  integer, 
  timestamp, 
  boolean,
  jsonb,
  index
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// Users table - anonymous users with session IDs
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: text("session_id").unique(),
  isPremium: boolean("is_premium").notNull().default(false),
  subscriptionExpiry: timestamp("subscription_expiry"),
  aiUsageCount: integer("ai_usage_count").notNull().default(0),
  aiUsageResetDate: timestamp("ai_usage_reset_date").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Bible books
export const bibleBooks = pgTable("bible_books", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  testament: text("testament").notNull(), // 'old' or 'new'
  bookOrder: integer("book_order").notNull(),
  chaptersCount: integer("chapters_count").notNull(),
});

// Bible verses
export const bibleVerses = pgTable("bible_verses", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => bibleBooks.id),
  chapter: integer("chapter").notNull(),
  verse: integer("verse").notNull(),
  text: text("text").notNull(),
}, (table) => ({
  bookChapterVerseIdx: index("book_chapter_verse_idx").on(table.bookId, table.chapter, table.verse),
}));

// Daily verses pool
export const dailyVerses = pgTable("daily_verses", {
  id: serial("id").primaryKey(),
  verseId: integer("verse_id").notNull().references(() => bibleVerses.id),
  date: timestamp("date").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Reading plans templates
export const readingPlans = pgTable("reading_plans", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  duration: text("duration").notNull(),
  daysTotal: integer("days_total").notNull(),
  description: text("description").notNull(),
  planData: jsonb("plan_data").notNull(), // Array of daily readings
});

// User reading progress
export const userReadingProgress = pgTable("user_reading_progress", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  planId: integer("plan_id").notNull().references(() => readingPlans.id),
  currentDay: integer("current_day").notNull().default(0),
  completedDays: jsonb("completed_days").notNull().default([]), // Array of completed day numbers
  startedAt: timestamp("started_at").notNull().defaultNow(),
  lastReadAt: timestamp("last_read_at"),
}, (table) => ({
  userPlanIdx: index("user_plan_idx").on(table.userId, table.planId),
}));

// Highlighted verses
export const highlightedVerses = pgTable("highlighted_verses", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  verseId: integer("verse_id").notNull().references(() => bibleVerses.id),
  color: text("color").notNull(), // 'yellow', 'green', 'blue', 'pink', 'orange'
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userVerseIdx: index("user_verse_idx").on(table.userId, table.verseId),
}));

// Emotions catalog
export const emotions = pgTable("emotions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
  color: text("color").notNull(),
});

// Topics catalog
export const topics = pgTable("topics", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
});

// Emotion-Verse mappings - contains full verse text (independent from bible_verses)
export const emotionVerses = pgTable("emotion_verses", {
  id: serial("id").primaryKey(),
  emotionId: integer("emotion_id").notNull().references(() => emotions.id),
  bookName: text("book_name").notNull(),
  chapter: integer("chapter").notNull(),
  verse: integer("verse").notNull(),
  verseText: text("verse_text").notNull(),
}, (table) => ({
  emotionIdx: index("emotion_idx").on(table.emotionId),
}));

// Topic-Verse mappings - contains full verse text (independent from bible_verses)
export const topicVerses = pgTable("topic_verses", {
  id: serial("id").primaryKey(),
  topicId: integer("topic_id").notNull().references(() => topics.id),
  bookName: text("book_name").notNull(),
  chapter: integer("chapter").notNull(),
  verse: integer("verse").notNull(),
  verseText: text("verse_text").notNull(),
}, (table) => ({
  topicIdx: index("topic_idx").on(table.topicId),
}));

// Children's stories
export const childStories = pgTable("child_stories", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  ageGroup: text("age_group").notNull(),
  imageEmoji: text("image_emoji"),
  content: text("content").notNull(),
  orderIndex: integer("order_index").notNull(),
});

// Calendar Daily Verses - One verse per day of the year (367 days)
// Uses month + day to determine the verse, NOT linked to bible_verses table
export const calendarDailyVerses = pgTable("calendar_daily_verses", {
  id: serial("id").primaryKey(),
  dayIndex: integer("day_index").notNull().unique(),
  month: integer("month").notNull(),
  day: integer("day").notNull(),
  verseText: text("verse_text").notNull(),
  verseReference: text("verse_reference").notNull(),
  theme: text("theme"),
}, (table) => ({
  monthDayIdx: index("month_day_idx").on(table.month, table.day),
}));

// AI Emotion Verses - OLD table (deprecated, kept for backward compatibility)
// This is SEPARATE from the UI emotions table (8 emotions)
export const aiEmotionVerses = pgTable("ai_emotion_verses", {
  id: serial("id").primaryKey(),
  emotionName: text("emotion_name").notNull(),
  emotionGroup: text("emotion_group").notNull(),
  verseText: text("verse_text").notNull(),
  verseReference: text("verse_reference").notNull(),
  tone: text("tone").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  emotionNameIdx: index("ai_emotion_name_idx").on(table.emotionName),
  emotionGroupIdx: index("ai_emotion_group_idx").on(table.emotionGroup),
}));

// NEW AI Emotions table - Two-level emotion system (core_emotion → sub_emotion)
// This is the PRIMARY table for AI emotion detection and verse selection
// Contains 1000 rows with 10 core emotions and ~100 sub-emotions
export const aiEmotions = pgTable("ai_emotions", {
  id: serial("id").primaryKey(),
  coreEmotion: text("core_emotion").notNull(),
  subEmotion: text("sub_emotion").notNull(),
  verseText: text("verse_text").notNull(),
  verseReference: text("verse_reference").notNull(),
  tone: text("tone").notNull().default("تعزية"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  coreEmotionIdx: index("ai_emotions_core_idx").on(table.coreEmotion),
  subEmotionIdx: index("ai_emotions_sub_idx").on(table.subEmotion),
}));

// AI Emotion Examples - Reference phrases for semantic emotion classification
// Used as context examples for GPT, NOT as exact lookup table
export const aiEmotionExamples = pgTable("ai_emotion_examples", {
  id: serial("id").primaryKey(),
  userPhrase: text("user_phrase").notNull(),
  primaryEmotion: text("primary_emotion").notNull(),
  secondaryEmotions: text("secondary_emotions"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  emotionIdx: index("ai_example_emotion_idx").on(table.primaryEmotion),
}));

// AI User Phrases - Common user expressions mapped to core emotions
// This is a SUPPORTING table for semantic phrase matching
// It does NOT contain verses - only maps phrases to emotions
// Verses come from ai_emotions table only
export const aiUserPhrases = pgTable("ai_user_phrases", {
  id: serial("id").primaryKey(),
  phrase: text("phrase").notNull(),
  emotionKey: text("emotion_key").notNull(), // Maps to core_emotion in ai_emotions
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  phraseIdx: index("ai_user_phrases_phrase_idx").on(table.phrase),
  emotionKeyIdx: index("ai_user_phrases_emotion_idx").on(table.emotionKey),
}));

// AI usage log
export const aiUsageLog = pgTable("ai_usage_log", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  modelType: text("model_type").notNull(), // 'free' or 'paid'
  query: text("query").notNull(),
  response: text("response"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("user_created_idx").on(table.userId, table.createdAt),
}));

// Reading Groups
export const readingGroups = pgTable("reading_groups", {
  id: serial("id").primaryKey(),
  groupCode: varchar("group_code", { length: 10 }).notNull().unique(),
  name: text("name").notNull(),
  churchName: text("church_name"),
  churchId: integer("church_id"),
  ageGroup: text("age_group"),
  description: text("description"),
  leaderName: text("leader_name").notNull(),
  leaderKey: text("leader_key").notNull(),
  todayBook: text("today_book"),
  todayChapter: integer("today_chapter"),
  challengeTotal: integer("challenge_total").default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const groupMembers = pgTable("group_members", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  userName: text("user_name").notNull(),
  memberKey: text("member_key").notNull(),
  isAdmin: boolean("is_admin").default(false),
  isMuted: boolean("is_muted").default(false),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const groupReadingLogs = pgTable("group_reading_logs", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  userName: text("user_name").notNull(),
  book: text("book").notNull(),
  chapter: integer("chapter").notNull(),
  date: text("date").notNull(),
  timeSpent: integer("time_spent").default(0),
  scrollPercent: integer("scroll_percent").default(0),
  quality: text("quality").default("unknown"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const groupMessages = pgTable("group_messages", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  userName: text("user_name").notNull(),
  message: text("message").notNull(),
  isPinned: boolean("is_pinned").default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Group Missions (weekly reading missions)
export const groupMissions = pgTable("group_missions", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  title: text("title").notNull(),
  bookName: text("book_name").notNull(),
  startChapter: integer("start_chapter").notNull(),
  endChapter: integer("end_chapter").notNull(),
  deadline: text("deadline").notNull(),
  createdBy: text("created_by").notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Church Reading Challenges
export const churchChallenges = pgTable("church_challenges", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  bookName: text("book_name").notNull(),
  startChapter: integer("start_chapter").notNull(),
  endChapter: integer("end_chapter").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const challengeParticipants = pgTable("challenge_participants", {
  id: serial("id").primaryKey(),
  challengeId: integer("challenge_id").notNull(),
  groupId: integer("group_id").notNull(),
  totalChaptersRead: integer("total_chapters_read").default(0),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

// Churches
export const churches = pgTable("churches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  governorate: text("governorate").notNull(),
  adminName: text("admin_name").notNull(),
  adminPhone: text("admin_phone").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const churchAdmins = pgTable("church_admins", {
  id: serial("id").primaryKey(),
  churchId: integer("church_id").notNull(),
  phone: text("phone").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Zod schemas
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export const selectUserSchema = createSelectSchema(users);

export const insertBibleBookSchema = createInsertSchema(bibleBooks).omit({ id: true });
export const selectBibleBookSchema = createSelectSchema(bibleBooks);

export const insertBibleVerseSchema = createInsertSchema(bibleVerses).omit({ id: true });
export const selectBibleVerseSchema = createSelectSchema(bibleVerses);

export const insertDailyVerseSchema = createInsertSchema(dailyVerses).omit({ id: true, createdAt: true });
export const selectDailyVerseSchema = createSelectSchema(dailyVerses);

export const insertReadingPlanSchema = createInsertSchema(readingPlans).omit({ id: true });
export const selectReadingPlanSchema = createSelectSchema(readingPlans);

export const insertUserReadingProgressSchema = createInsertSchema(userReadingProgress).omit({ id: true, startedAt: true });
export const selectUserReadingProgressSchema = createSelectSchema(userReadingProgress);

export const insertHighlightedVerseSchema = createInsertSchema(highlightedVerses).omit({ id: true, createdAt: true });
export const selectHighlightedVerseSchema = createSelectSchema(highlightedVerses);

export const insertEmotionSchema = createInsertSchema(emotions).omit({ id: true });
export const selectEmotionSchema = createSelectSchema(emotions);

export const insertTopicSchema = createInsertSchema(topics).omit({ id: true });
export const selectTopicSchema = createSelectSchema(topics);

export const insertEmotionVerseSchema = createInsertSchema(emotionVerses).omit({ id: true });
export const selectEmotionVerseSchema = createSelectSchema(emotionVerses);

export const insertTopicVerseSchema = createInsertSchema(topicVerses).omit({ id: true });
export const selectTopicVerseSchema = createSelectSchema(topicVerses);

export const insertChildStorySchema = createInsertSchema(childStories).omit({ id: true });
export const selectChildStorySchema = createSelectSchema(childStories);

export const insertAiEmotionVerseSchema = createInsertSchema(aiEmotionVerses).omit({ id: true, createdAt: true, updatedAt: true });
export const selectAiEmotionVerseSchema = createSelectSchema(aiEmotionVerses);

export const insertAiEmotionsSchema = createInsertSchema(aiEmotions).omit({ id: true, createdAt: true, updatedAt: true });
export const selectAiEmotionsSchema = createSelectSchema(aiEmotions);

export const insertAiEmotionExampleSchema = createInsertSchema(aiEmotionExamples).omit({ id: true, createdAt: true });
export const selectAiEmotionExampleSchema = createSelectSchema(aiEmotionExamples);

export const insertAiUsageLogSchema = createInsertSchema(aiUsageLog).omit({ id: true, createdAt: true });
export const selectAiUsageLogSchema = createSelectSchema(aiUsageLog);

export const insertAiUserPhraseSchema = createInsertSchema(aiUserPhrases).omit({ id: true, createdAt: true });
export const selectAiUserPhraseSchema = createSelectSchema(aiUserPhrases);

export const insertCalendarDailyVerseSchema = createInsertSchema(calendarDailyVerses).omit({ id: true });
export const selectCalendarDailyVerseSchema = createSelectSchema(calendarDailyVerses);

// TypeScript types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type BibleBook = typeof bibleBooks.$inferSelect;
export type InsertBibleBook = z.infer<typeof insertBibleBookSchema>;

export type BibleVerse = typeof bibleVerses.$inferSelect;
export type InsertBibleVerse = z.infer<typeof insertBibleVerseSchema>;

export type DailyVerse = typeof dailyVerses.$inferSelect;
export type InsertDailyVerse = z.infer<typeof insertDailyVerseSchema>;

export type ReadingPlan = typeof readingPlans.$inferSelect;
export type InsertReadingPlan = z.infer<typeof insertReadingPlanSchema>;

export type UserReadingProgress = typeof userReadingProgress.$inferSelect;
export type InsertUserReadingProgress = z.infer<typeof insertUserReadingProgressSchema>;

export type HighlightedVerse = typeof highlightedVerses.$inferSelect;
export type InsertHighlightedVerse = z.infer<typeof insertHighlightedVerseSchema>;

export type Emotion = typeof emotions.$inferSelect;
export type InsertEmotion = z.infer<typeof insertEmotionSchema>;

export type Topic = typeof topics.$inferSelect;
export type InsertTopic = z.infer<typeof insertTopicSchema>;

export type EmotionVerse = typeof emotionVerses.$inferSelect;
export type InsertEmotionVerse = z.infer<typeof insertEmotionVerseSchema>;

export type TopicVerse = typeof topicVerses.$inferSelect;
export type InsertTopicVerse = z.infer<typeof insertTopicVerseSchema>;

export type ChildStory = typeof childStories.$inferSelect;
export type InsertChildStory = z.infer<typeof insertChildStorySchema>;

export type AiEmotionVerse = typeof aiEmotionVerses.$inferSelect;
export type InsertAiEmotionVerse = z.infer<typeof insertAiEmotionVerseSchema>;

export type AiEmotion = typeof aiEmotions.$inferSelect;
export type InsertAiEmotion = z.infer<typeof insertAiEmotionsSchema>;

export type AiEmotionExample = typeof aiEmotionExamples.$inferSelect;
export type InsertAiEmotionExample = z.infer<typeof insertAiEmotionExampleSchema>;

export type AiUsageLog = typeof aiUsageLog.$inferSelect;
export type InsertAiUsageLog = z.infer<typeof insertAiUsageLogSchema>;

export type AiUserPhrase = typeof aiUserPhrases.$inferSelect;
export type InsertAiUserPhrase = z.infer<typeof insertAiUserPhraseSchema>;

export type CalendarDailyVerse = typeof calendarDailyVerses.$inferSelect;
export type InsertCalendarDailyVerse = z.infer<typeof insertCalendarDailyVerseSchema>;

export const insertReadingGroupSchema = createInsertSchema(readingGroups).omit({ id: true, createdAt: true });
export const insertGroupMemberSchema = createInsertSchema(groupMembers).omit({ id: true, joinedAt: true });
export const insertGroupReadingLogSchema = createInsertSchema(groupReadingLogs).omit({ id: true, createdAt: true });
export const insertGroupMessageSchema = createInsertSchema(groupMessages).omit({ id: true, createdAt: true, isPinned: true });

export type ReadingGroup = typeof readingGroups.$inferSelect;
export type InsertReadingGroup = z.infer<typeof insertReadingGroupSchema>;
export type GroupMember = typeof groupMembers.$inferSelect;
export type InsertGroupMember = z.infer<typeof insertGroupMemberSchema>;
export type GroupReadingLog = typeof groupReadingLogs.$inferSelect;
export type InsertGroupReadingLog = z.infer<typeof insertGroupReadingLogSchema>;
export type GroupMessage = typeof groupMessages.$inferSelect;
export type InsertGroupMessage = z.infer<typeof insertGroupMessageSchema>;

export const insertGroupMissionSchema = createInsertSchema(groupMissions).omit({ id: true, createdAt: true });
export type GroupMission = typeof groupMissions.$inferSelect;
export type InsertGroupMission = z.infer<typeof insertGroupMissionSchema>;

export const insertChurchSchema = createInsertSchema(churches).omit({ id: true, createdAt: true, status: true });
export const insertChurchAdminSchema = createInsertSchema(churchAdmins).omit({ id: true, createdAt: true });
export type Church = typeof churches.$inferSelect;
export type InsertChurch = z.infer<typeof insertChurchSchema>;
export type ChurchAdmin = typeof churchAdmins.$inferSelect;
export type InsertChurchAdmin = z.infer<typeof insertChurchAdminSchema>;

export const groupJoinRequests = pgTable("group_join_requests", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  userName: text("user_name").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGroupJoinRequestSchema = createInsertSchema(groupJoinRequests).omit({ id: true, createdAt: true });
export type GroupJoinRequest = typeof groupJoinRequests.$inferSelect;
export type InsertGroupJoinRequest = z.infer<typeof insertGroupJoinRequestSchema>;

export const groupAssignments = pgTable("group_assignments", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  type: text("type").notNull(),
  title: text("title"),
  bookName: text("book_name").notNull(),
  chapters: jsonb("chapters").notNull(),
  assignedBy: text("assigned_by").notNull(),
  assignedDate: text("assigned_date").notNull(),
  deadline: text("deadline"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const assignmentReadings = pgTable("assignment_readings", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").notNull(),
  groupId: integer("group_id").notNull(),
  userName: text("user_name").notNull(),
  bookName: text("book_name").notNull(),
  chapter: integer("chapter").notNull(),
  timeSpent: integer("time_spent").default(0),
  scrollCount: integer("scroll_count").default(0),
  completed: boolean("completed").default(false),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGroupAssignmentSchema = createInsertSchema(groupAssignments).omit({ id: true, createdAt: true });
export const insertAssignmentReadingSchema = createInsertSchema(assignmentReadings).omit({ id: true, createdAt: true });
export type GroupAssignment = typeof groupAssignments.$inferSelect;
export type InsertGroupAssignment = z.infer<typeof insertGroupAssignmentSchema>;
export type AssignmentReading = typeof assignmentReadings.$inferSelect;
export type InsertAssignmentReading = z.infer<typeof insertAssignmentReadingSchema>;

export const insertChurchChallengeSchema = createInsertSchema(churchChallenges).omit({ id: true, createdAt: true });
export const insertChallengeParticipantSchema = createInsertSchema(challengeParticipants).omit({ id: true, joinedAt: true });
export type ChurchChallenge = typeof churchChallenges.$inferSelect;
export type InsertChurchChallenge = z.infer<typeof insertChurchChallengeSchema>;
export type ChallengeParticipant = typeof challengeParticipants.$inferSelect;
export type InsertChallengeParticipant = z.infer<typeof insertChallengeParticipantSchema>;
