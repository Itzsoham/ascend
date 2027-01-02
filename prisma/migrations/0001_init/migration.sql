-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessedAction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "resultReference" TEXT NOT NULL,
    "resultPayload" JSONB,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessedAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL DEFAULT '',
    "avatarAccent" TEXT NOT NULL DEFAULT '#38bdf8',
    "journeyStartAt" TEXT NOT NULL,
    "journeyStartDate" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "createdWithAppVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
    "activityManagementMode" TEXT NOT NULL DEFAULT 'manual',
    "accountabilityMode" TEXT NOT NULL DEFAULT 'balanced',
    "weeklyReviewMode" TEXT NOT NULL DEFAULT 'both',
    "focusDomains" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "dayBoundaryTime" TEXT NOT NULL DEFAULT '04:00',
    "qualifyingDayRule" TEXT NOT NULL DEFAULT 'at_least_one_completion',
    "qualifyingMinXp" INTEGER NOT NULL DEFAULT 20,
    "theme" TEXT NOT NULL DEFAULT 'dark',
    "soundEnabled" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'active',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributeState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "currentXp" INTEGER NOT NULL DEFAULT 0,
    "currentLevel" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttributeState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributeTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attributeCode" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "xpTransactionId" TEXT NOT NULL,
    "occurredAt" TEXT,
    "exactTimeKnown" BOOLEAN NOT NULL DEFAULT true,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ascensionDayKey" TEXT NOT NULL,
    "reversalOfTransactionId" TEXT,
    "isReversal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AttributeTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Habit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "categoryId" TEXT NOT NULL,
    "trackingType" TEXT NOT NULL,
    "targetValue" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "targetUnit" TEXT NOT NULL DEFAULT 'check-in',
    "frequencyConfig" JSONB NOT NULL,
    "difficulty" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL,
    "primaryAttributeCode" TEXT NOT NULL,
    "secondaryAttributeCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "legacySource" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Habit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitCompletion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "habitNameSnapshot" TEXT NOT NULL,
    "categoryIdSnapshot" TEXT NOT NULL,
    "primaryAttributeSnapshot" TEXT NOT NULL,
    "secondaryAttributeSnapshot" TEXT,
    "xpAwardedSnapshot" INTEGER NOT NULL,
    "occurredAt" TEXT,
    "exactTimeKnown" BOOLEAN NOT NULL DEFAULT true,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ascensionDayKey" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unitSnapshot" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'valid',
    "reversedByEventId" TEXT,
    "xpTransactionId" TEXT NOT NULL,
    "legacyMetadata" JSONB,

    CONSTRAINT "HabitCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL,
    "primaryAttributeCode" TEXT NOT NULL,
    "secondaryAttributeCode" TEXT,
    "dueDate" TEXT,
    "recurrenceConfig" JSONB,
    "attachmentMeta" JSONB,
    "status" TEXT NOT NULL DEFAULT 'active',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestChecklistItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "completedAt" TEXT,

    CONSTRAINT "QuestChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestDailyChecklistProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "ascensionDayKey" TEXT NOT NULL,
    "checkedItemIds" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestDailyChecklistProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestCompletion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "questTitleSnapshot" TEXT NOT NULL,
    "questTypeSnapshot" TEXT NOT NULL,
    "categoryIdSnapshot" TEXT NOT NULL,
    "primaryAttributeSnapshot" TEXT NOT NULL,
    "secondaryAttributeSnapshot" TEXT,
    "xpAwardedSnapshot" INTEGER NOT NULL,
    "occurredAt" TEXT NOT NULL,
    "exactTimeKnown" BOOLEAN NOT NULL DEFAULT true,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ascensionDayKey" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "checklistSnapshot" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'valid',
    "reversedByEventId" TEXT,
    "xpTransactionId" TEXT NOT NULL,

    CONSTRAINT "QuestCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestGroup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "categoryId" TEXT NOT NULL,
    "bonusXp" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestGroupItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "QuestGroupItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestGroupBonusAward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "ascensionDayKey" TEXT NOT NULL,
    "bonusXp" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'valid',
    "xpTransactionId" TEXT NOT NULL,
    "reversedByEventId" TEXT,
    "occurredAt" TEXT NOT NULL,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestGroupBonusAward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XpTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "occurredAt" TEXT,
    "exactTimeKnown" BOOLEAN NOT NULL DEFAULT true,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ascensionDayKey" TEXT NOT NULL,
    "reversalOfTransactionId" TEXT,
    "isReversal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "XpTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "occurredAt" TEXT,
    "exactTimeKnown" BOOLEAN NOT NULL DEFAULT true,
    "recordedAt" TEXT NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ascensionDayKey" TEXT,
    "timezone" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ActivityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "qualifiesForStreak" BOOLEAN NOT NULL DEFAULT false,
    "xpEarned" INTEGER NOT NULL DEFAULT 0,
    "completedHabitCount" INTEGER NOT NULL DEFAULT 0,
    "completedQuestCount" INTEGER NOT NULL DEFAULT 0,
    "isRestDay" BOOLEAN NOT NULL DEFAULT false,
    "reflection" TEXT NOT NULL DEFAULT '',
    "legacyMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "completedSummary" TEXT NOT NULL DEFAULT '',
    "wentWell" TEXT NOT NULL DEFAULT '',
    "learned" TEXT NOT NULL DEFAULT '',
    "needsAttention" TEXT NOT NULL DEFAULT '',
    "tomorrowFocus" TEXT NOT NULL DEFAULT '',
    "mood" TEXT NOT NULL DEFAULT '',
    "energy" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStartDayKey" TEXT NOT NULL,
    "weekEndDayKey" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'both',
    "calculatedSnapshot" JSONB NOT NULL,
    "wentWell" TEXT NOT NULL DEFAULT '',
    "progressOverlooked" TEXT NOT NULL DEFAULT '',
    "learned" TEXT NOT NULL DEFAULT '',
    "difficulties" TEXT NOT NULL DEFAULT '',
    "needsAttention" TEXT NOT NULL DEFAULT '',
    "nextWeekFocus" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MigrationArchive" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "rawPayload" TEXT NOT NULL,
    "migratedAt" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "summary" JSONB NOT NULL,

    CONSTRAINT "MigrationArchive_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT 'Sparkles',
    "categoryId" TEXT NOT NULL,
    "primaryAttributeCode" TEXT NOT NULL,
    "secondaryAttributeCode" TEXT,
    "currentLevel" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'available',
    "currentStageId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillStage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL,
    "unlockConfig" JSONB NOT NULL,
    "completionConfig" JSONB NOT NULL,
    "milestoneBonusXp" INTEGER NOT NULL DEFAULT 25,
    "status" TEXT NOT NULL DEFAULT 'locked',
    "unlockedAt" TEXT,
    "completedAt" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "SkillStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillStageActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "SkillStageActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillStageProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "progressKey" TEXT NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "targetValue" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkillStageProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DungeonTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "categoryId" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 7,
    "checkpointTemplate" JSONB NOT NULL DEFAULT '[]',
    "completionConfig" JSONB NOT NULL,
    "safetyNotes" TEXT NOT NULL DEFAULT '',
    "isBuiltIn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DungeonTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DungeonInstance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "categoryId" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "primaryAttributeCode" TEXT NOT NULL DEFAULT 'DIS',
    "secondaryAttributeCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "abandonReason" TEXT,
    "startAt" TEXT NOT NULL,
    "targetEndAt" TEXT NOT NULL,
    "completedAt" TEXT,
    "completionConfigSnapshot" JSONB NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 50,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DungeonInstance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DungeonCheckpoint" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dungeonInstanceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL,
    "completionConfig" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "completedAt" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "DungeonCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DungeonActivityLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dungeonInstanceId" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "DungeonActivityLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'Award',
    "category" TEXT NOT NULL,
    "rarity" TEXT NOT NULL DEFAULT 'Common',
    "unlockConfig" JSONB NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 0,
    "isBuiltIn" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AchievementUnlock" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "unlockedAt" TEXT NOT NULL,
    "progressSnapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unlocked',
    "revokedAt" TEXT,

    CONSTRAINT "AchievementUnlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "unlockConfig" JSONB NOT NULL,
    "rewardId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT 'Gift',
    "rarity" TEXT NOT NULL DEFAULT 'Common',
    "estimatedCost" TEXT,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "linkedMilestoneId" TEXT,
    "unlockedAt" TEXT,
    "redeemedAt" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "title" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "time" TEXT NOT NULL DEFAULT '20:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "repeatConfig" JSONB NOT NULL DEFAULT '{}',
    "lastTriggeredAt" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reminderId" TEXT NOT NULL,
    "scheduledAt" TEXT NOT NULL,
    "triggeredAt" TEXT,
    "status" TEXT NOT NULL,
    "errorMessage" TEXT,

    CONSTRAINT "NotificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE INDEX "ProcessedAction_userId_processedAt_idx" ON "ProcessedAction"("userId", "processedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessedAction_userId_actionId_key" ON "ProcessedAction"("userId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "Profile_userId_key" ON "Profile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Settings_userId_key" ON "Settings"("userId");

-- CreateIndex
CREATE INDEX "Category_userId_status_idx" ON "Category"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AttributeState_userId_code_key" ON "AttributeState"("userId", "code");

-- CreateIndex
CREATE INDEX "AttributeTransaction_userId_attributeCode_idx" ON "AttributeTransaction"("userId", "attributeCode");

-- CreateIndex
CREATE INDEX "AttributeTransaction_userId_xpTransactionId_idx" ON "AttributeTransaction"("userId", "xpTransactionId");

-- CreateIndex
CREATE INDEX "AttributeTransaction_userId_ascensionDayKey_idx" ON "AttributeTransaction"("userId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "Habit_userId_status_idx" ON "Habit"("userId", "status");

-- CreateIndex
CREATE INDEX "Habit_userId_categoryId_idx" ON "Habit"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "HabitCompletion_userId_habitId_ascensionDayKey_idx" ON "HabitCompletion"("userId", "habitId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "HabitCompletion_userId_ascensionDayKey_status_idx" ON "HabitCompletion"("userId", "ascensionDayKey", "status");

-- CreateIndex
CREATE INDEX "Quest_userId_status_type_idx" ON "Quest"("userId", "status", "type");

-- CreateIndex
CREATE INDEX "Quest_userId_categoryId_idx" ON "Quest"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "QuestChecklistItem_userId_questId_idx" ON "QuestChecklistItem"("userId", "questId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestDailyChecklistProgress_userId_questId_ascensionDayKey_key" ON "QuestDailyChecklistProgress"("userId", "questId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "QuestCompletion_userId_questId_ascensionDayKey_idx" ON "QuestCompletion"("userId", "questId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "QuestCompletion_userId_ascensionDayKey_status_idx" ON "QuestCompletion"("userId", "ascensionDayKey", "status");

-- CreateIndex
CREATE INDEX "QuestGroup_userId_status_idx" ON "QuestGroup"("userId", "status");

-- CreateIndex
CREATE INDEX "QuestGroupItem_userId_groupId_idx" ON "QuestGroupItem"("userId", "groupId");

-- CreateIndex
CREATE INDEX "QuestGroupItem_userId_questId_idx" ON "QuestGroupItem"("userId", "questId");

-- CreateIndex
CREATE INDEX "QuestGroupBonusAward_userId_groupId_occurrenceKey_status_idx" ON "QuestGroupBonusAward"("userId", "groupId", "occurrenceKey", "status");

-- CreateIndex
CREATE INDEX "XpTransaction_userId_ascensionDayKey_idx" ON "XpTransaction"("userId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "XpTransaction_userId_reversalOfTransactionId_idx" ON "XpTransaction"("userId", "reversalOfTransactionId");

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_recordedAt_idx" ON "ActivityEvent"("userId", "recordedAt");

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_ascensionDayKey_idx" ON "ActivityEvent"("userId", "ascensionDayKey");

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_type_idx" ON "ActivityEvent"("userId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "DailyRecord_userId_dayKey_key" ON "DailyRecord"("userId", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReview_userId_dayKey_key" ON "DailyReview"("userId", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyReview_userId_weekStartDayKey_key" ON "WeeklyReview"("userId", "weekStartDayKey");

-- CreateIndex
CREATE UNIQUE INDEX "MigrationArchive_userId_sourceKey_key" ON "MigrationArchive"("userId", "sourceKey");

-- CreateIndex
CREATE INDEX "Skill_userId_status_idx" ON "Skill"("userId", "status");

-- CreateIndex
CREATE INDEX "SkillStage_userId_skillId_sortOrder_idx" ON "SkillStage"("userId", "skillId", "sortOrder");

-- CreateIndex
CREATE INDEX "SkillStageActivity_userId_stageId_idx" ON "SkillStageActivity"("userId", "stageId");

-- CreateIndex
CREATE UNIQUE INDEX "SkillStageProgress_userId_stageId_progressKey_key" ON "SkillStageProgress"("userId", "stageId", "progressKey");

-- CreateIndex
CREATE INDEX "DungeonTemplate_userId_idx" ON "DungeonTemplate"("userId");

-- CreateIndex
CREATE INDEX "DungeonInstance_userId_status_idx" ON "DungeonInstance"("userId", "status");

-- CreateIndex
CREATE INDEX "DungeonCheckpoint_userId_dungeonInstanceId_sortOrder_idx" ON "DungeonCheckpoint"("userId", "dungeonInstanceId", "sortOrder");

-- CreateIndex
CREATE INDEX "DungeonActivityLink_userId_dungeonInstanceId_idx" ON "DungeonActivityLink"("userId", "dungeonInstanceId");

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_userId_code_key" ON "Achievement"("userId", "code");

-- CreateIndex
CREATE INDEX "AchievementUnlock_userId_achievementId_status_idx" ON "AchievementUnlock"("userId", "achievementId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Milestone_userId_code_key" ON "Milestone"("userId", "code");

-- CreateIndex
CREATE INDEX "Reward_userId_status_idx" ON "Reward"("userId", "status");

-- CreateIndex
CREATE INDEX "Reminder_userId_enabled_idx" ON "Reminder"("userId", "enabled");

-- CreateIndex
CREATE INDEX "NotificationEvent_userId_reminderId_scheduledAt_idx" ON "NotificationEvent"("userId", "reminderId", "scheduledAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessedAction" ADD CONSTRAINT "ProcessedAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settings" ADD CONSTRAINT "Settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributeState" ADD CONSTRAINT "AttributeState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributeTransaction" ADD CONSTRAINT "AttributeTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCompletion" ADD CONSTRAINT "HabitCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestChecklistItem" ADD CONSTRAINT "QuestChecklistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestDailyChecklistProgress" ADD CONSTRAINT "QuestDailyChecklistProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestCompletion" ADD CONSTRAINT "QuestCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestGroup" ADD CONSTRAINT "QuestGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestGroupItem" ADD CONSTRAINT "QuestGroupItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestGroupBonusAward" ADD CONSTRAINT "QuestGroupBonusAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpTransaction" ADD CONSTRAINT "XpTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyRecord" ADD CONSTRAINT "DailyRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyReview" ADD CONSTRAINT "DailyReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyReview" ADD CONSTRAINT "WeeklyReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MigrationArchive" ADD CONSTRAINT "MigrationArchive_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Skill" ADD CONSTRAINT "Skill_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStage" ADD CONSTRAINT "SkillStage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageActivity" ADD CONSTRAINT "SkillStageActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageProgress" ADD CONSTRAINT "SkillStageProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonTemplate" ADD CONSTRAINT "DungeonTemplate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonInstance" ADD CONSTRAINT "DungeonInstance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonCheckpoint" ADD CONSTRAINT "DungeonCheckpoint_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonActivityLink" ADD CONSTRAINT "DungeonActivityLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Achievement" ADD CONSTRAINT "Achievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AchievementUnlock" ADD CONSTRAINT "AchievementUnlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reward" ADD CONSTRAINT "Reward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationEvent" ADD CONSTRAINT "NotificationEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

