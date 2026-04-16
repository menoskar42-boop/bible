# Bible Companion App (رفيق الكتاب المقدس)

## Overview

A full-stack Arabic Bible companion web application designed to encourage daily reading, provide spiritual comfort, and facilitate Bible study. The app follows a hybrid AI model where free users get basic features with a free AI model, while premium subscribers access advanced AI capabilities. The application respects the Bible as sacred text - it never generates or creates verses, only helps with understanding, categorization, and intelligent search.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight client-side routing)
- **State Management**: TanStack React Query for server state
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom Arabic-friendly design system
- **Animations**: Framer Motion for smooth transitions
- **Build Tool**: Vite with custom plugins for Replit integration

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript with ESM modules
- **Session Management**: express-session with cookie-based sessions
- **API Design**: RESTful endpoints under `/api/*` prefix
- **Authentication**: Session-based anonymous users with premium upgrade path

### Data Storage
- **Database**: PostgreSQL via Drizzle ORM
- **Schema Location**: `shared/schema.ts` (shared between client and server)
- **Migrations**: Drizzle Kit with `db:push` command
- **Key Tables**: users, bibleBooks, bibleVerses, dailyVerses, readingPlans, userReadingProgress, highlightedVerses, emotions, topics, childStories, aiUsageLogs, readingGroups, groupMembers, groupReadingLogs, groupMessages, groupMissions, groupAssignments, assignmentReadings, churches, churchAdmins, churchChallenges, challengeParticipants

### AI Service Architecture
- **Hybrid Model**: Local rule-based matching for common queries, external AI for complex requests
- **Usage Limits**: Free users have daily AI request limits, premium users get unlimited access
- **Safety**: AI is used only for understanding and search, never for generating biblical content

### Directory Structure
```
├── client/src/           # React frontend
│   ├── components/       # UI components (layout, home, ui)
│   ├── pages/           # Route pages
│   ├── hooks/           # Custom React hooks
│   └── lib/             # Utilities, API client, data
├── server/              # Express backend
│   ├── routes.ts        # API route definitions
│   ├── storage.ts       # Database operations
│   ├── ai-service.ts    # AI integration layer
│   ├── auth.ts          # Session and user management
│   ├── group-routes.ts  # Reading group API routes (includes assignment endpoints)
│   ├── church-routes.ts # Church management API routes
│   └── challenge-routes.ts # Church reading challenge routes
├── shared/              # Shared code between client/server
│   └── schema.ts        # Drizzle database schema
└── migrations/          # Database migrations
```

### Design Patterns
- **RTL Support**: Full Arabic right-to-left layout with appropriate fonts (Amiri, Tajawal, Noto Naskh Arabic)
- **Dark Mode**: System preference detection with manual toggle
- **Mobile-First**: Responsive design with bottom navigation for mobile
- **Session-Based Users**: Anonymous users created automatically on first visit

## External Dependencies

### Database
- **PostgreSQL**: Primary database (requires DATABASE_URL environment variable)
- **Drizzle ORM**: Type-safe database queries and schema management

### AI Services
- **Google Generative AI** (@google/generative-ai): For premium AI features
- **OpenAI**: Alternative AI provider option

### Frontend Libraries
- **Radix UI**: Accessible component primitives
- **Embla Carousel**: Touch-friendly carousels
- **React Day Picker**: Calendar component
- **Recharts**: Data visualization

### Session & Security
- **express-session**: Server-side session management
- **connect-pg-simple**: PostgreSQL session store option
- **memorystore**: In-memory session store for development

### Environment Variables Required
- `DATABASE_URL`: PostgreSQL connection string
- `SESSION_SECRET`: Secret key for session encryption (defaults provided for development)
- AI API keys as needed for premium features

## SEO Implementation

### Meta Tags
- Dynamic meta tags per page via `SEOHead` component (`client/src/components/SEOHead.tsx`)
- Configuration in `client/src/lib/seo-config.ts`
- Pages with custom SEO: Home, Kids, Emotions, Plans, Bible

### Bot Snapshot Middleware (`server/bot-snapshot.ts`)
- Detects bot user agents (Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot, etc.)
- Serves lightweight static HTML snapshots for bots on `/bible?book=X&chapter=Y` routes
- Includes: title, meta description, canonical URL, OG tags, JSON-LD Article schema, full verse text, AI summary paragraph, and internal navigation links
- LRU in-memory cache (max 300 entries, 24h TTL) for performance
- Static page snapshots for homepage, /bible, /plans, /emotions, /kids, /search, /about, /contact
- Normal users still get the full SPA experience (no UI changes)

### Dynamic Sitemap (`server/sitemap-generator.ts`)
- Dynamically generated at `/sitemap.xml` with proper XML format
- 1,198 URLs: 9 static pages + 1,189 book/chapter pages from database
- 12-hour in-memory cache
- Also serves dynamic `/robots.txt`

### Structured Data (JSON-LD)
- WebApplication schema for home page
- VideoObject schema for Kids video section
- Article/HowTo schemas for content pages
- Article schema per chapter in bot snapshots

### Image Alt Text
- All images have descriptive Arabic alt text
- Story images: `{title} - صورة {number}`
- Video thumbnails: `{video.title}`