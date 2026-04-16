import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Church } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link, useLocation } from 'wouter';
import { SEOHead } from '@/components/SEOHead';
import { getMinistryUser } from '@/lib/ministry-auth';

export default function GroupCreate() {
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!getMinistryUser()) {
      navigate('/ministry-auth');
    }
  }, [navigate]);

  return (
    <div className="container mx-auto px-4 py-6 max-w-lg">
      <SEOHead />
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <Card className="p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-4">
            <Church className="w-8 h-8 text-amber-600" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground mb-2">إنشاء المجموعات</h2>
          <p className="text-sm text-muted-foreground mb-4">
            يتم إنشاء المجموعات داخل صفحة الكنيسة فقط.
            <br />
            تصفح الكنائس المسجلة أو قدّم طلب تسجيل كنيستك.
          </p>
          <div className="flex gap-3 justify-center">
            <Link href="/church">
              <Button data-testid="button-browse-churches">تصفح الكنائس</Button>
            </Link>
            <Link href="/church-request">
              <Button variant="outline" data-testid="button-request-new-church">طلب إنشاء صفحة للكنيسة</Button>
            </Link>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
