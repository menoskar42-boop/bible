import type { Express } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { ensureSessionUser, getCurrentUser, checkPremiumStatus, checkAiUsageLimit } from "./auth";
import { processAiQuery } from "./ai-service";
import { insertHighlightedVerseSchema, insertUserReadingProgressSchema } from "@shared/schema";
import { seedRelationsIfNeeded, startBackgroundImport, getImportJobStatus, reseedEmotionsAndTopics, importAiEmotionVersesFromCsv, importAiEmotionExamplesFromCsv, appendAiEmotionExamples100k, seedCalendarDailyVerses } from "./auto-seed";
import { getBookIntro, getChapterTafsir, getVerseTafsir, listAvailableBooks } from "./tafsir-service";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Health check endpoint (no auth required)
  app.get('/api/health', async (_req, res) => {
    try {
      const books = await storage.getAllBooks();
      const emotions = await storage.getAllEmotions();
      res.json({
        status: 'ok',
        data: {
          booksCount: books.length,
          emotionsCount: emotions.length,
          seeded: books.length === 66 && emotions.length === 8
        }
      });
    } catch (error) {
      res.status(500).json({ status: 'error', message: 'Database check failed' });
    }
  });

  // Manual seed endpoint for emotion_verses and topic_verses (no auth required)
  // Use ?force=true to clear and reseed
  app.get('/api/seed/relations', async (req, res) => {
    try {
      const force = req.query.force === 'true';
      const result = await seedRelationsIfNeeded(force);
      res.json({
        status: 'ok',
        message: result.message,
        emotionVersesAdded: result.emotionVersesAdded,
        topicVersesAdded: result.topicVersesAdded
      });
    } catch (error) {
      console.error('[seed/relations] Error:', error);
      res.status(500).json({ status: 'error', message: 'Seeding failed' });
    }
  });

  // Recovery endpoint: reimport Bible verses in BACKGROUND (no auth required)
  // Use ?force=true to clear existing verses and reimport
  // Returns immediately - check /api/seed/verses/status for progress
  app.get('/api/seed/verses', (req, res) => {
    const force = req.query.force === 'true';
    console.log(`[API] Starting background Bible verses reimport... (force=${force})`);
    const result = startBackgroundImport(force);
    res.json({
      status: result.started ? 'accepted' : 'error',
      message: result.message
    });
  });

  // Status endpoint for verse import job
  app.get('/api/seed/verses/status', (_req, res) => {
    const status = getImportJobStatus();
    res.json(status);
  });

  // Fix duplicate verses in bible_verses table
  app.get('/api/fix/duplicate-verses', async (_req, res) => {
    try {
      console.log('[API] Checking for duplicate verses...');
      
      // Find duplicates
      const duplicates = await storage.findDuplicateVerses();
      
      if (duplicates.length === 0) {
        res.json({
          status: 'ok',
          message: 'No duplicate verses found',
          duplicatesFixed: 0
        });
        return;
      }
      
      // Delete duplicates (keeping the first one)
      const deletedCount = await storage.deleteDuplicateVerses();
      
      res.json({
        status: 'ok',
        message: `Fixed ${deletedCount} duplicate verses`,
        duplicatesFixed: deletedCount,
        duplicatesFound: duplicates.length
      });
    } catch (error) {
      console.error('[API] Error fixing duplicates:', error);
      res.status(500).json({ status: 'error', message: 'Failed to fix duplicates' });
    }
  });

  // Fix duplicate verses in emotion_verses table
  app.get('/api/fix/duplicate-emotion-verses', async (_req, res) => {
    try {
      console.log('[API] Checking for duplicate emotion verses...');
      
      const duplicates = await storage.findDuplicateEmotionVerses();
      
      if (duplicates.length === 0) {
        res.json({
          status: 'ok',
          message: 'No duplicate emotion verses found',
          duplicatesFixed: 0
        });
        return;
      }
      
      const deletedCount = await storage.deleteDuplicateEmotionVerses();
      
      res.json({
        status: 'ok',
        message: `Fixed ${deletedCount} duplicate emotion verses`,
        duplicatesFixed: deletedCount,
        duplicatesFound: duplicates.length
      });
    } catch (error) {
      console.error('[API] Error fixing emotion duplicates:', error);
      res.status(500).json({ status: 'error', message: 'Failed to fix emotion duplicates' });
    }
  });

  // Fix duplicate verses in topic_verses table
  app.get('/api/fix/duplicate-topic-verses', async (_req, res) => {
    try {
      console.log('[API] Checking for duplicate topic verses...');
      
      const duplicates = await storage.findDuplicateTopicVerses();
      
      if (duplicates.length === 0) {
        res.json({
          status: 'ok',
          message: 'No duplicate topic verses found',
          duplicatesFixed: 0
        });
        return;
      }
      
      const deletedCount = await storage.deleteDuplicateTopicVerses();
      
      res.json({
        status: 'ok',
        message: `Fixed ${deletedCount} duplicate topic verses`,
        duplicatesFixed: deletedCount,
        duplicatesFound: duplicates.length
      });
    } catch (error) {
      console.error('[API] Error fixing topic duplicates:', error);
      res.status(500).json({ status: 'error', message: 'Failed to fix topic duplicates' });
    }
  });

  // Reseed emotions and topics with correct data (for production fix)
  app.get('/api/seed/emotions', async (_req, res) => {
    try {
      console.log('[API] Reseeding emotions and topics...');
      const result = await reseedEmotionsAndTopics();
      res.json({
        status: 'ok',
        ...result
      });
    } catch (error) {
      console.error('[API] Error reseeding:', error);
      res.status(500).json({ status: 'error', message: 'Reseeding failed' });
    }
  });

  // Import AI emotion verses from CSV (for AI classification)
  app.get('/api/seed/ai-emotions', async (_req, res) => {
    try {
      console.log('[API] Importing AI emotion verses from CSV...');
      const result = await importAiEmotionVersesFromCsv();
      res.json({
        status: result.success ? 'ok' : 'error',
        ...result
      });
    } catch (error) {
      console.error('[API] Error importing AI emotions:', error);
      res.status(500).json({ status: 'error', message: 'Import failed' });
    }
  });

  // Get distinct AI emotions (for reference)
  app.get('/api/ai-emotions', async (_req, res) => {
    try {
      const emotions = await storage.getDistinctAiEmotions();
      res.json({ emotions, count: emotions.length });
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch AI emotions' });
    }
  });

  // Import AI emotion examples from CSV (for semantic classification)
  app.get('/api/seed/ai-examples', async (_req, res) => {
    try {
      console.log('[API] Importing AI emotion examples from CSV...');
      const result = await importAiEmotionExamplesFromCsv();
      res.json({
        status: result.success ? 'ok' : 'error',
        ...result
      });
    } catch (error) {
      console.error('[API] Error importing AI examples:', error);
      res.status(500).json({ status: 'error', message: 'Import failed' });
    }
  });

  // Append 100k AI emotion examples from large CSV (without clearing existing data)
  app.get('/api/seed/ai-examples-100k', async (_req, res) => {
    try {
      console.log('[API] Appending 100k AI emotion examples from CSV...');
      res.setHeader('Content-Type', 'application/json');
      const result = await appendAiEmotionExamples100k();
      res.json({
        status: result.success ? 'ok' : 'error',
        ...result
      });
    } catch (error) {
      console.error('[API] Error appending AI examples:', error);
      res.status(500).json({ status: 'error', message: 'Import failed' });
    }
  });

  // Seed calendar daily verses from CSV
  app.get('/api/seed/calendar-verses', async (_req, res) => {
    try {
      console.log('[API] Importing calendar daily verses from CSV...');
      const result = await seedCalendarDailyVerses();
      res.json({
        status: result.success ? 'ok' : 'error',
        ...result
      });
    } catch (error) {
      console.error('[API] Error importing calendar verses:', error);
      res.status(500).json({ status: 'error', message: 'Import failed' });
    }
  });

  app.get('/api/tafsir/books', (_req, res) => {
    try {
      const books = listAvailableBooks();
      res.json({ books });
    } catch (error) {
      res.status(500).json({ message: 'Failed to list tafsir books' });
    }
  });

  app.get('/api/tafsir/book-intro/:csvName', (req, res) => {
    try {
      const csvName = decodeURIComponent(req.params.csvName);
      const intro = getBookIntro(csvName);
      res.json({ tafsir: intro });
    } catch (error) {
      console.error('[tafsir] book-intro error:', error);
      res.status(500).json({ message: 'Failed to fetch book intro' });
    }
  });

  app.get('/api/tafsir/chapter/:csvName/:chapter', (req, res) => {
    try {
      const csvName = decodeURIComponent(req.params.csvName);
      const chapter = parseInt(req.params.chapter, 10);
      const tafsir = getChapterTafsir(csvName, chapter);
      res.json({ tafsir });
    } catch (error) {
      console.error('[tafsir] chapter error:', error);
      res.status(500).json({ message: 'Failed to fetch chapter tafsir' });
    }
  });

  app.get('/api/tafsir/verse/:csvName/:chapter/:verse', (req, res) => {
    try {
      const csvName = decodeURIComponent(req.params.csvName);
      const chapter = parseInt(req.params.chapter, 10);
      const verse = parseInt(req.params.verse, 10);
      const tafsir = getVerseTafsir(csvName, chapter, verse);
      res.json({ tafsir });
    } catch (error) {
      console.error('[tafsir] verse error:', error);
      res.status(500).json({ message: 'Failed to fetch verse tafsir' });
    }
  });

  app.use('/api/*', ensureSessionUser);

  app.get('/api/user', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const isPremium = await checkPremiumStatus(user);
      const usageCheck = await checkAiUsageLimit(user);

      res.json({
        id: user.id,
        isPremium,
        aiUsageRemaining: usageCheck.remaining,
        subscriptionExpiry: user.subscriptionExpiry,
      });
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch user' });
    }
  });

  app.post('/api/user/premium', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + 1);

      const updatedUser = await storage.updateUserPremiumStatus(user.id, true, expiryDate);

      res.json({
        success: true,
        isPremium: true,
        subscriptionExpiry: updatedUser.subscriptionExpiry,
      });
    } catch (error) {
      res.status(500).json({ message: 'Failed to update premium status' });
    }
  });

  app.get('/api/books', async (_req, res) => {
    try {
      const books = await storage.getAllBooks();
      res.json(books);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch books' });
    }
  });

  app.get('/api/books/:testament', async (req, res) => {
    try {
      const testament = req.params.testament as 'old' | 'new';
      if (testament !== 'old' && testament !== 'new') {
        return res.status(400).json({ message: 'Invalid testament' });
      }

      const books = await storage.getBooksByTestament(testament);
      res.json(books);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch books' });
    }
  });

  app.get('/api/verses/book/:bookId', async (req, res) => {
    try {
      const bookId = parseInt(req.params.bookId);
      const chapter = req.query.chapter ? parseInt(req.query.chapter as string) : undefined;

      const verses = await storage.getVersesByBook(bookId, chapter);
      res.json(verses);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch verses' });
    }
  });

  app.get('/api/books/:bookId/chapters', async (req, res) => {
    try {
      const bookId = parseInt(req.params.bookId);
      const chapters = await storage.getChaptersForBook(bookId);
      res.json(chapters);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch chapters' });
    }
  });

  app.get('/api/verses/search', async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query) {
        return res.status(400).json({ message: 'Query parameter required' });
      }

      const limit = req.query.limit ? parseInt(req.query.limit as string) : 30;
      const smart = req.query.smart !== 'false';
      
      if (smart) {
        const results = await storage.smartSearchVerses(query, limit);
        res.json(results);
      } else {
        const verses = await storage.searchVerses(query, limit);
        res.json(verses);
      }
    } catch (error) {
      console.error('[search] Error:', error);
      res.status(500).json({ message: 'Failed to search verses' });
    }
  });

  app.get('/api/search/smart', async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query) {
        return res.status(400).json({ message: 'Query parameter required' });
      }

      const limit = req.query.limit ? parseInt(req.query.limit as string) : 30;
      const results = await storage.smartSearchVerses(query, limit);
      
      res.json({
        query,
        count: results.length,
        results
      });
    } catch (error) {
      console.error('[smart-search] Error:', error);
      res.status(500).json({ message: 'Failed to search verses' });
    }
  });

  app.get('/api/daily-verse', async (_req, res) => {
    try {
      const today = new Date();
      const month = today.getMonth() + 1;
      const day = today.getDate();
      
      const calendarVerse = await storage.getCalendarDailyVerse(month, day);
      
      if (calendarVerse) {
        const refParts = calendarVerse.verseReference.match(/^(.+?)\s*(\d+):(\d+)$/);
        const bookName = refParts ? refParts[1] : calendarVerse.verseReference;
        const chapter = refParts ? parseInt(refParts[2]) : 1;
        const verseNum = refParts ? parseInt(refParts[3]) : 1;
        
        return res.json({
          id: calendarVerse.id,
          verseId: calendarVerse.id,
          date: today.toISOString().split('T')[0],
          verse: {
            id: calendarVerse.id,
            text: calendarVerse.verseText,
            chapter: chapter,
            verse: verseNum,
          },
          book: {
            name: bookName,
          },
          theme: calendarVerse.theme,
        });
      }
      
      return res.json(null);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch daily verse' });
    }
  });

  app.get('/api/reading-plans', async (_req, res) => {
    try {
      const plans = await storage.getAllReadingPlans();
      res.json(plans);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch reading plans' });
    }
  });

  app.get('/api/reading-plans/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const plan = await storage.getReadingPlanById(id);

      if (!plan) {
        return res.status(404).json({ message: 'Plan not found' });
      }

      res.json(plan);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch reading plan' });
    }
  });

  app.get('/api/user/progress', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const progress = await storage.getAllUserProgress(user.id);
      res.json(progress);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch progress' });
    }
  });

  app.post('/api/user/progress', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const validated = insertUserReadingProgressSchema.parse({
        ...req.body,
        userId: user.id,
      });

      const progress = await storage.createUserProgress(validated);
      res.json(progress);
    } catch (error) {
      res.status(400).json({ message: 'Invalid request data' });
    }
  });

  app.put('/api/user/progress/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { currentDay, completedDays } = req.body;

      const progress = await storage.updateUserProgress(id, currentDay, completedDays);
      res.json(progress);
    } catch (error) {
      res.status(400).json({ message: 'Failed to update progress' });
    }
  });

  app.get('/api/user/highlights', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const highlights = await storage.getUserHighlights(user.id);
      res.json(highlights);
    } catch (error) {
      console.error('Highlights fetch error:', error);
      res.status(500).json({ message: 'Failed to fetch highlights' });
    }
  });

  app.post('/api/user/highlights', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const validated = insertHighlightedVerseSchema.parse({
        ...req.body,
        userId: user.id,
      });

      const highlight = await storage.createHighlight(validated);
      res.json(highlight);
    } catch (error) {
      res.status(400).json({ message: 'Invalid request data' });
    }
  });

  app.delete('/api/user/highlights/:id', async (req, res) => {
    try {
      const user = await getCurrentUser(req);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const id = parseInt(req.params.id);
      await storage.deleteHighlight(id, user.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: 'Failed to delete highlight' });
    }
  });

  app.get('/api/emotions', async (_req, res) => {
    try {
      const emotions = await storage.getAllEmotions();
      res.json(emotions);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch emotions' });
    }
  });

  app.get('/api/emotions/:id/verses', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const verses = await storage.getVersesByEmotion(id);

      const flatVerses = verses.map((verse) => ({
        id: verse.id,
        bookName: verse.bookName,
        chapter: verse.chapter,
        verse: verse.verse,
        text: verse.verseText,
      }));

      res.json(flatVerses);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch emotion verses' });
    }
  });

  app.get('/api/topics', async (_req, res) => {
    try {
      const topics = await storage.getAllTopics();
      res.json(topics);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch topics' });
    }
  });

  app.get('/api/topics/:id/verses', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const verses = await storage.getVersesByTopic(id);

      const flatVerses = verses.map((verse) => ({
        id: verse.id,
        bookName: verse.bookName,
        chapter: verse.chapter,
        verse: verse.verse,
        text: verse.verseText,
      }));

      res.json(flatVerses);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch topic verses' });
    }
  });

  app.get('/api/child-stories', async (_req, res) => {
    try {
      const stories = await storage.getAllChildStories();
      res.json(stories);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch stories' });
    }
  });

  app.get('/api/child-stories/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const story = await storage.getChildStoryById(id);

      if (!story) {
        return res.status(404).json({ message: 'Story not found' });
      }

      res.json(story);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch story' });
    }
  });

  // AI Query endpoint - works with or without session for maximum compatibility
  app.post('/api/ai/query', async (req, res) => {
    try {
      console.log(`[AI-Route] Received AI query request, sessionID: ${req.sessionID?.substring(0, 8) || 'none'}...`);
      
      // Try to get user from session, but don't require it
      let user = await getCurrentUser(req);
      
      // If no user in session, create a temporary anonymous user object for the query
      if (!user) {
        console.log('[AI-Route] No user in session, using anonymous user for AI query');
        user = {
          id: 'anonymous',
          sessionId: req.sessionID || 'anonymous',
          isPremium: false,
          aiUsageCount: 0,
          aiUsageResetDate: new Date(),
          subscriptionExpiry: null,
          createdAt: new Date(),
        };
      } else {
        console.log(`[AI-Route] User found: ${user.id}`);
      }

      const { query } = req.body;
      console.log(`[AI-Route] Query: "${query?.substring(0, 50)}..."`);
      
      if (!query || typeof query !== 'string') {
        console.log('[AI-Route] Invalid query');
        return res.status(400).json({ message: 'Query is required' });
      }

      console.log('[AI-Route] Processing AI query...');
      const result = await processAiQuery(user, query);
      console.log(`[AI-Route] AI query result: success=${result.success}, emotion=${result.detectedEmotion}`);
      
      res.json(result);
    } catch (error) {
      console.error('[AI-Route] AI query failed:', error);
      res.status(500).json({ message: 'AI query failed' });
    }
  });

  return httpServer;
}
