import { DailyVerse } from '@/components/home/DailyVerse';
import { TodayReading } from '@/components/home/TodayReading';
import { QuickActions } from '@/components/home/QuickActions';
import { ReadingPlansPreview } from '@/components/home/ReadingPlansPreview';
import { Disclaimer } from '@/components/home/Disclaimer';
import { SEOHead } from '@/components/SEOHead';

export default function Home() {
  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      <SEOHead />
      <div className="space-y-6">
        <DailyVerse />
        
        <div className="grid lg:grid-cols-2 gap-6">
          <TodayReading />
          <ReadingPlansPreview />
        </div>
        
        <QuickActions />
        
        <Disclaimer />
      </div>
    </div>
  );
}
