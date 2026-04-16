import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search as SearchIcon, Sparkles, Book, Clock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api, type BibleVerse } from '@/lib/api';
import { SEOHead } from '@/components/SEOHead';

const recentSearches = [
  'المحبة',
  'الصبر',
  'السلام',
  'الإيمان',
  'الرجاء',
  'الفرح'
];

export default function Search() {
  const [query, setQuery] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const { data: searchResults, isLoading } = useQuery({
    queryKey: ['searchVerses', searchTerm],
    queryFn: () => api.verses.search(searchTerm, 20),
    enabled: hasSearched && searchTerm.length > 0,
  });

  const { data: user } = useQuery({
    queryKey: ['user'],
    queryFn: api.user.get,
  });

  const aiSearchMutation = useMutation({
    mutationFn: (query: string) => api.ai.query(query),
  });

  const handleSearch = () => {
    if (query.trim()) {
      setSearchTerm(query.trim());
      setHasSearched(true);
    }
  };

  const handleAiSearch = () => {
    if (query.trim()) {
      aiSearchMutation.mutate(query.trim());
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      <SEOHead />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-md">
            <SearchIcon className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">بحث في الكتاب المقدس</h1>
            <p className="text-sm text-muted-foreground">ابحث بالكلمات أو المعنى</p>
          </div>
        </div>

        <Card className="p-4 mb-6">
          <div className="flex gap-2">
            <Input
              type="search"
              placeholder="ابحث عن كلمة أو موضوع..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="flex-1"
              data-testid="input-search"
            />
            <Button onClick={handleSearch} disabled={isLoading} data-testid="button-search">
              <SearchIcon className="w-4 h-4 ml-2" />
              بحث
            </Button>
          </div>

          <div className="flex items-center gap-2 mt-3 pt-3 border-t">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="w-3 h-3" />
              بحث
            </Badge>
            {user?.isPremium ? (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleAiSearch}
                disabled={aiSearchMutation.isPending || !query.trim()}
              >
                <Sparkles className="w-3 h-3 ml-1" />
                {aiSearchMutation.isPending ? 'جاري البحث...' : 'استخدم الذكاء الاصطناعي'}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">
                النسخة المدفوعة تدعم البحث بالمعنى والسياق
              </span>
            )}
          </div>
        </Card>

        {aiSearchMutation.data?.response && (
          <Card className="p-6 mb-6 bg-primary/5">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-5 h-5 text-primary" />
              <h3 className="font-display text-lg font-bold">نتيجة البحث الذكي</h3>
            </div>
            <p className="whitespace-pre-wrap text-foreground leading-relaxed">
              {aiSearchMutation.data.response}
            </p>
          </Card>
        )}

        {!hasSearched ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium text-muted-foreground">عمليات بحث مقترحة</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((search) => (
                <Button
                  key={search}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery(search);
                    setSearchTerm(search);
                    setHasSearched(true);
                  }}
                  data-testid={`recent-search-${search}`}
                >
                  {search}
                </Button>
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-muted-foreground">
                {isLoading ? 'جاري البحث...' : `نتائج البحث عن "${searchTerm}" (${searchResults?.length || 0} نتيجة)`}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setSearchTerm('');
                  setHasSearched(false);
                  aiSearchMutation.reset();
                }}
                data-testid="button-clear-search"
              >
                مسح البحث
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />
                ))}
              </div>
            ) : searchResults && searchResults.length > 0 ? (
              <div className="space-y-3">
                {searchResults.map((result, index) => (
                  <motion.div
                    key={result.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Card className="p-4 hover:shadow-md transition-shadow cursor-pointer" data-testid={`result-${index}`}>
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <Book className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-primary mb-1">
                            {result.book?.name || `سفر ${result.bookId}`} {result.chapter}:{result.verse}
                          </p>
                          <p className="font-display text-xl md:text-2xl leading-loose text-foreground">{result.text}</p>
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                ))}
              </div>
            ) : (
              <Card className="p-8 text-center">
                <SearchIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="font-display text-lg font-semibold text-foreground mb-2">
                  لا توجد نتائج
                </h3>
                <p className="text-sm text-muted-foreground">
                  جرب كلمات بحث مختلفة
                </p>
              </Card>
            )}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
