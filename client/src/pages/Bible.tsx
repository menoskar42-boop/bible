import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearch, useLocation } from 'wouter';
import { motion } from 'framer-motion';
import { Book, ChevronDown, ChevronLeft, ChevronRight, Highlighter, Check, Volume2, BookText, BookOpen, X, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type BibleBook, type BibleVerse } from '@/lib/api';
import { fetchBookIntro, fetchChapterTafsir, fetchVerseTafsir } from '@/lib/tafsir-csv-service';
import { getVideoId } from '@/lib/video-links-data';
import { getBibleChapterSEO, getTafsirSEO, getVerseTafsirSEO } from '@/lib/seo-config';
import { SEOHead } from '@/components/SEOHead';
import { TafsirText } from '@/components/TafsirText';
import { saveHighlightedVerse, removeHighlightedVerse } from '@/lib/saved-verses';

type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';

const highlightColors: { color: HighlightColor; label: string; class: string }[] = [
  { color: 'yellow', label: 'أصفر', class: 'bg-yellow-400' },
  { color: 'green', label: 'أخضر', class: 'bg-green-400' },
  { color: 'blue', label: 'أزرق', class: 'bg-blue-400' },
  { color: 'pink', label: 'وردي', class: 'bg-pink-400' },
  { color: 'orange', label: 'برتقالي', class: 'bg-orange-400' },
];

export default function Bible() {
  const searchString = useSearch();
  const [, navigate] = useLocation();
  const urlParams = new URLSearchParams(searchString);
  const urlBook = urlParams.get('book');
  const urlChapter = urlParams.get('chapter');
  const initialLoadDone = useRef(false);

  const [selectedBook, setSelectedBook] = useState<BibleBook | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [skipChapterReset, setSkipChapterReset] = useState<boolean>(false);
  const [readerDialogOpen, setReaderDialogOpen] = useState(false);
  const [selectedVerseForHighlight, setSelectedVerseForHighlight] = useState<number | null>(null);
  const [tafsirDialogOpen, setTafsirDialogOpen] = useState(false);
  const [tafsirDialogType, setTafsirDialogType] = useState<'intro' | 'chapter' | 'verse'>('chapter');
  const [tafsirVerseNum, setTafsirVerseNum] = useState<number>(0);
  const [tafsirText, setTafsirText] = useState<string | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: oldTestamentBooks, isLoading: oldLoading } = useQuery({
    queryKey: ['books', 'old'],
    queryFn: () => api.books.getByTestament('old'),
  });

  const { data: newTestamentBooks, isLoading: newLoading } = useQuery({
    queryKey: ['books', 'new'],
    queryFn: () => api.books.getByTestament('new'),
  });

  const allBooks = useMemo(() => {
    const books = [...(oldTestamentBooks || []), ...(newTestamentBooks || [])];
    return books.sort((a, b) => a.bookOrder - b.bookOrder);
  }, [oldTestamentBooks, newTestamentBooks]);

  useEffect(() => {
    if (initialLoadDone.current) return;
    
    const booksLoaded = oldTestamentBooks !== undefined || newTestamentBooks !== undefined;
    if (!booksLoaded) return;
    
    if (!urlBook) {
      initialLoadDone.current = true;
      return;
    }
    
    const foundBook = allBooks.find(b => b.name === urlBook);
    
    if (foundBook) {
      setSkipChapterReset(true);
      setSelectedBook(foundBook);
      if (urlChapter) {
        const parsedChapter = parseInt(urlChapter, 10);
        if (!isNaN(parsedChapter) && parsedChapter >= 1 && parsedChapter <= foundBook.chaptersCount) {
          setSelectedChapter(parsedChapter);
        }
      }
      setReaderDialogOpen(true);
    }
    
    initialLoadDone.current = true;
    navigate('/bible', { replace: true });
  }, [urlBook, urlChapter, oldTestamentBooks, newTestamentBooks, navigate, allBooks]);

  const { data: chapters } = useQuery({
    queryKey: ['chapters', selectedBook?.id],
    queryFn: () => api.books.getChapters(selectedBook!.id),
    enabled: !!selectedBook,
  });

  const { data: verses, isLoading: versesLoading } = useQuery({
    queryKey: ['verses', selectedBook?.id, selectedChapter],
    queryFn: () => api.verses.getByBook(selectedBook!.id, selectedChapter),
    enabled: !!selectedBook && readerDialogOpen,
  });

  const { data: highlights } = useQuery({
    queryKey: ['highlights'],
    queryFn: api.highlights.getAll,
  });

  const createHighlight = useMutation({
    mutationFn: (data: { verseId: number; color: string }) =>
      api.highlights.create(data.verseId, data.color),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['highlights'] });
      setSelectedVerseForHighlight(null);
    },
  });

  const deleteHighlight = useMutation({
    mutationFn: (id: number) => api.highlights.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['highlights'] });
      setSelectedVerseForHighlight(null);
    },
  });

  const getVerseHighlight = (verseId: number): HighlightColor | undefined => {
    const highlight = highlights?.find(h => h.verseId === verseId);
    return highlight?.color as HighlightColor | undefined;
  };

  const getHighlightId = (verseId: number): number | undefined => {
    return highlights?.find(h => h.verseId === verseId)?.id;
  };

  const handleHighlight = (verseId: number, color: HighlightColor) => {
    const existingId = getHighlightId(verseId);
    if (existingId) {
      deleteHighlight.mutate(existingId);
    }
    createHighlight.mutate({ verseId, color });

    const verse = verses?.find(v => v.id === verseId);
    if (verse && selectedBook) {
      const ref = `${selectedBook.name} ${verse.chapter}:${verse.verse}`;
      removeHighlightedVerse(ref);
      saveHighlightedVerse(verse.text, ref, color);
    }
  };

  const removeHighlight = (verseId: number) => {
    const highlightId = getHighlightId(verseId);
    if (highlightId) {
      deleteHighlight.mutate(highlightId);
    }
    const verse = verses?.find(v => v.id === verseId);
    if (verse && selectedBook) {
      const ref = `${selectedBook.name} ${verse.chapter}:${verse.verse}`;
      removeHighlightedVerse(ref);
    }
  };

  const getHighlightClass = (color?: HighlightColor) => {
    if (!color) return '';
    return `verse-highlight-${color}`;
  };

  const handleChapterClick = (chapter: number) => {
    setSelectedChapter(chapter);
    setReaderDialogOpen(true);
  };

  const handleListenClick = () => {
    if (!selectedBook) return;
    const videoId = getVideoId(selectedBook.name, selectedChapter);
    setCurrentVideoId(videoId);
    setVideoModalOpen(true);
  };

  const goToNextChapter = useCallback(() => {
    if (!selectedBook || allBooks.length === 0) return;
    if (selectedChapter < selectedBook.chaptersCount) {
      setSelectedChapter(selectedChapter + 1);
    } else {
      const currentBookIndex = allBooks.findIndex(b => b.id === selectedBook.id);
      if (currentBookIndex < allBooks.length - 1) {
        const nextBook = allBooks[currentBookIndex + 1];
        setSkipChapterReset(true);
        setSelectedBook(nextBook);
        setSelectedChapter(1);
      }
    }
  }, [selectedBook, selectedChapter, allBooks]);

  const goToPrevChapter = useCallback(() => {
    if (!selectedBook || allBooks.length === 0) return;
    if (selectedChapter > 1) {
      setSelectedChapter(selectedChapter - 1);
    } else {
      const currentBookIndex = allBooks.findIndex(b => b.id === selectedBook.id);
      if (currentBookIndex > 0) {
        const prevBook = allBooks[currentBookIndex - 1];
        setSkipChapterReset(true);
        setSelectedBook(prevBook);
        setSelectedChapter(prevBook.chaptersCount);
      }
    }
  }, [selectedBook, selectedChapter, allBooks]);

  const isFirstChapterOfFirstBook = selectedBook && allBooks.length > 0 &&
    allBooks[0].id === selectedBook.id && selectedChapter === 1;

  const isLastChapterOfLastBook = selectedBook && allBooks.length > 0 &&
    allBooks[allBooks.length - 1].id === selectedBook.id &&
    selectedChapter === selectedBook.chaptersCount;

  const goToVideoNextChapter = useCallback(() => {
    if (!selectedBook || allBooks.length === 0) return;
    let nextBook = selectedBook;
    let nextChapter = selectedChapter;
    if (selectedChapter < selectedBook.chaptersCount) {
      nextChapter = selectedChapter + 1;
    } else {
      const currentBookIndex = allBooks.findIndex(b => b.id === selectedBook.id);
      if (currentBookIndex < allBooks.length - 1) {
        nextBook = allBooks[currentBookIndex + 1];
        nextChapter = 1;
      } else {
        return;
      }
    }
    setSkipChapterReset(true);
    setSelectedBook(nextBook);
    setSelectedChapter(nextChapter);
    setCurrentVideoId(getVideoId(nextBook.name, nextChapter));
  }, [selectedBook, selectedChapter, allBooks]);

  const goToVideoPrevChapter = useCallback(() => {
    if (!selectedBook || allBooks.length === 0) return;
    let prevBook = selectedBook;
    let prevChapter = selectedChapter;
    if (selectedChapter > 1) {
      prevChapter = selectedChapter - 1;
    } else {
      const currentBookIndex = allBooks.findIndex(b => b.id === selectedBook.id);
      if (currentBookIndex > 0) {
        prevBook = allBooks[currentBookIndex - 1];
        prevChapter = prevBook.chaptersCount;
      } else {
        return;
      }
    }
    setSkipChapterReset(true);
    setSelectedBook(prevBook);
    setSelectedChapter(prevChapter);
    setCurrentVideoId(getVideoId(prevBook.name, prevChapter));
  }, [selectedBook, selectedChapter, allBooks]);

  useEffect(() => {
    if (selectedBook) {
      if (skipChapterReset) {
        setSkipChapterReset(false);
      } else {
        setSelectedChapter(1);
      }
    }
  }, [selectedBook?.id]);

  const dynamicSEO = useMemo(() => {
    if (!selectedBook) return null;
    if (tafsirDialogOpen && tafsirDialogType === 'chapter') {
      return getTafsirSEO(selectedBook.name, selectedChapter);
    }
    if (tafsirDialogOpen && tafsirDialogType === 'verse') {
      return getVerseTafsirSEO(selectedBook.name, selectedChapter, tafsirVerseNum);
    }
    return getBibleChapterSEO(selectedBook.name, selectedChapter);
  }, [selectedBook, selectedChapter, tafsirDialogOpen, tafsirDialogType, tafsirVerseNum]);

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      <SEOHead dynamicSEO={dynamicSEO} />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-md">
            <Book className="w-6 h-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">الكتاب المقدس</h1>
            <p className="text-sm text-muted-foreground">تصفح الأسفار والإصحاحات</p>
          </div>
        </div>

        <Tabs defaultValue="old" className="mb-6">
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="old" data-testid="tab-old-testament">العهد القديم</TabsTrigger>
            <TabsTrigger value="new" data-testid="tab-new-testament">العهد الجديد</TabsTrigger>
          </TabsList>

          <TabsContent value="old" className="mt-4">
            {oldLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="h-10 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <ScrollArea className="h-48">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {oldTestamentBooks?.map((book) => (
                    <Button
                      key={book.id}
                      variant={selectedBook?.id === book.id ? 'default' : 'outline'}
                      size="sm"
                      className="justify-start text-sm"
                      onClick={() => setSelectedBook(book)}
                      data-testid={`book-${book.id}`}
                    >
                      {book.name}
                    </Button>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          <TabsContent value="new" className="mt-4">
            {newLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="h-10 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <ScrollArea className="h-48">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {newTestamentBooks?.map((book) => (
                    <Button
                      key={book.id}
                      variant={selectedBook?.id === book.id ? 'default' : 'outline'}
                      size="sm"
                      className="justify-start text-sm"
                      onClick={() => setSelectedBook(book)}
                      data-testid={`book-${book.id}`}
                    >
                      {book.name}
                    </Button>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>
        </Tabs>

        {selectedBook && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6"
          >
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-4">
                <span className="font-semibold text-foreground">{selectedBook.name}</span>
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">اختر إصحاحاً</span>
              </div>
              <div className="flex gap-1 flex-wrap">
                {chapters?.map((chapter) => (
                  <Button
                    key={chapter}
                    variant={selectedChapter === chapter && readerDialogOpen ? 'default' : 'ghost'}
                    size="sm"
                    className="w-10 h-10 p-0 text-base"
                    onClick={() => handleChapterClick(chapter)}
                    data-testid={`chapter-${chapter}`}
                  >
                    {chapter}
                  </Button>
                ))}
              </div>
            </Card>
          </motion.div>
        )}

      <Dialog open={readerDialogOpen} onOpenChange={(open) => { setReaderDialogOpen(open); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0" data-testid="dialog-bible-reader">
          <DialogHeader className="p-4 pb-2 border-b">
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" onClick={() => setReaderDialogOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
              <DialogTitle className="font-display text-lg" data-testid="text-bible-reader-title">
                {selectedBook ? `${selectedBook.name} - الإصحاح ${selectedChapter}` : ''}
              </DialogTitle>
              <div className="text-xs text-muted-foreground">
                {selectedBook ? `${selectedChapter} / ${selectedBook.chaptersCount}` : ''}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4" dir="rtl">
            {versesLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <span className="mr-2 text-sm text-muted-foreground">جاري التحميل...</span>
              </div>
            ) : verses && verses.length > 0 ? (
              <>
                <div className="mb-4 pb-3 border-b flex flex-wrap justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={handleListenClick}
                    className="bg-gradient-to-r from-primary to-primary/80"
                    data-testid="button-listen-chapter"
                  >
                    <Volume2 className="w-4 h-4 ml-1" />
                    استمع للإصحاح
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!selectedBook) return;
                      setTafsirDialogType('intro');
                      setTafsirDialogOpen(true);
                      setTafsirText(null);
                      setTafsirLoading(true);
                      fetchBookIntro(selectedBook.name)
                        .then(text => { setTafsirText(text); setTafsirLoading(false); })
                        .catch(() => setTafsirLoading(false));
                    }}
                    className="bg-gradient-to-r from-primary to-primary/80"
                    data-testid="button-book-intro"
                  >
                    <BookOpen className="w-4 h-4 ml-1" />
                    مقدمة عن السفر
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!selectedBook) return;
                      setTafsirDialogType('chapter');
                      setTafsirDialogOpen(true);
                      setTafsirText(null);
                      setTafsirLoading(true);
                      fetchChapterTafsir(selectedBook.name, selectedChapter)
                        .then(text => { setTafsirText(text); setTafsirLoading(false); })
                        .catch(() => setTafsirLoading(false));
                    }}
                    className="bg-gradient-to-r from-primary to-primary/80"
                    data-testid="button-chapter-tafsir"
                  >
                    <BookText className="w-4 h-4 ml-1" />
                    تفسير الإصحاح
                  </Button>
                </div>
                <div className="space-y-4 font-display text-xl md:text-2xl leading-loose">
                  {verses?.map((verse) => {
                    const highlightColor = getVerseHighlight(verse.id);
                    return (
                      <div key={verse.id} className="group">
                        <div className="flex items-start gap-1">
                          <Popover
                            open={selectedVerseForHighlight === verse.id}
                            onOpenChange={(open) => setSelectedVerseForHighlight(open ? verse.id : null)}
                          >
                            <PopoverTrigger asChild>
                              <p
                                className={cn(
                                  'cursor-pointer transition-all rounded-lg p-2 -m-2 hover:bg-muted/50 flex-1',
                                  getHighlightClass(highlightColor)
                                )}
                                data-testid={`verse-${verse.id}`}
                              >
                                <span className="text-primary font-bold ml-2">{verse.verse}</span>
                                {verse.text}
                              </p>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-2" align="center">
                              <div className="flex items-center gap-1">
                                {highlightColors.map((hl) => (
                                  <button
                                    key={hl.color}
                                    className={cn(
                                      'w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110',
                                      hl.class
                                    )}
                                    onClick={() => handleHighlight(verse.id, hl.color)}
                                    data-testid={`highlight-${hl.color}`}
                                  >
                                    {highlightColor === hl.color && (
                                      <Check className="w-4 h-4 text-white" />
                                    )}
                                  </button>
                                ))}
                                {highlightColor && (
                                  <button
                                    className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium hover:bg-muted/80"
                                    onClick={() => removeHighlight(verse.id)}
                                    data-testid="remove-highlight"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </PopoverContent>
                          </Popover>
                          <button
                            className="mt-2 px-3 py-1.5 rounded text-sm font-medium text-primary/80 hover:text-primary hover:bg-primary/10 transition-colors shrink-0 whitespace-nowrap"
                            onClick={() => {
                              if (!selectedBook) return;
                              setTafsirDialogType('verse');
                              setTafsirVerseNum(verse.verse);
                              setTafsirDialogOpen(true);
                              setTafsirText(null);
                              setTafsirLoading(true);
                              fetchVerseTafsir(selectedBook.name, selectedChapter, verse.verse)
                                .then(text => { setTafsirText(text); setTafsirLoading(false); })
                                .catch(() => setTafsirLoading(false));
                            }}
                            data-testid={`button-verse-tafsir-${verse.verse}`}
                          >
                            تفسير الآية
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-8">
                لا توجد آيات متاحة
              </p>
            )}
          </div>

          <div className="p-3 border-t flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={goToPrevChapter}
              disabled={!!isFirstChapterOfFirstBook}
              className="flex-1"
              data-testid="button-bible-prev-chapter"
            >
              <ChevronRight className="w-4 h-4 ml-2" />
              السابق
            </Button>
            <span className="text-xs text-muted-foreground font-medium shrink-0 px-2 text-center leading-tight">
              {selectedBook?.name} {selectedChapter}
            </span>
            <Button
              onClick={goToNextChapter}
              disabled={!!isLastChapterOfLastBook}
              className="flex-1"
              data-testid="button-bible-next-chapter"
            >
              التالي
              <ChevronLeft className="w-4 h-4 mr-2" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

        <Dialog open={tafsirDialogOpen} onOpenChange={setTafsirDialogOpen}>
          <DialogContent className="max-w-md max-h-[85vh] flex flex-col" data-testid="dialog-commentary">
            <DialogHeader>
              <DialogTitle className="text-right font-display" data-testid="text-commentary-title">
                {tafsirDialogType === 'intro'
                  ? `مقدمة عن سفر ${selectedBook?.name}`
                  : tafsirDialogType === 'verse'
                  ? `تفسير ${selectedBook?.name} ${selectedChapter}:${tafsirVerseNum}`
                  : `تفسير ${selectedBook?.name} - الإصحاح ${selectedChapter}`}
              </DialogTitle>
            </DialogHeader>
            <div className="text-right flex-1 overflow-hidden flex flex-col">
              {tafsirLoading ? (
                <div className="flex items-center justify-center p-4">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span className="mr-2 text-sm text-muted-foreground">جاري تحميل التفسير...</span>
                </div>
              ) : tafsirText ? (
                <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: '60vh' }}>
                  <div className="p-4 bg-primary/5 rounded-lg whitespace-pre-wrap text-lg leading-loose font-body" dir="rtl" data-testid="text-tafsir-content">
                    <TafsirText text={tafsirText} />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center p-4" data-testid="text-no-tafsir">
                  لا يوجد تفسير متاح حاليًا.
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={videoModalOpen} onOpenChange={(open) => { setVideoModalOpen(open); if (!open) setCurrentVideoId(null); }}>
          <DialogContent className="max-w-3xl" data-testid="dialog-bible-video">
            <DialogHeader>
              <DialogTitle className="text-right font-display flex items-center justify-between">
                <span>استمع للإصحاح - {selectedBook?.name} {selectedChapter}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setVideoModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </DialogTitle>
            </DialogHeader>
            <div className="aspect-video w-full relative">
              {currentVideoId ? (
                <>
                  <div className="absolute inset-0 flex items-center justify-center bg-muted rounded-lg z-0">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                  <iframe
                    key={currentVideoId}
                    width="100%"
                    height="100%"
                    src={`https://www.youtube-nocookie.com/embed/${currentVideoId}?rel=0&modestbranding=1`}
                    title="YouTube video player"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="rounded-lg relative z-10"
                  />
                </>
              ) : (
                <div className="flex items-center justify-center h-full bg-muted rounded-lg">
                  <p className="text-muted-foreground text-center p-8 font-display">
                    لا توجد ملفات صوتية أو مرئية لهذا الإصحاح حالياً
                  </p>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 pt-3 border-t">
              <Button
                variant="outline"
                onClick={goToVideoPrevChapter}
                disabled={!!isFirstChapterOfFirstBook}
                className="flex-1"
                data-testid="button-video-prev-chapter"
              >
                <ChevronRight className="w-4 h-4 ml-2" />
                السابق
              </Button>
              <span className="text-sm text-muted-foreground font-medium shrink-0 text-center leading-tight">
                {selectedBook?.name} {selectedChapter}
              </span>
              <Button
                onClick={goToVideoNextChapter}
                disabled={!!isLastChapterOfLastBook}
                className="flex-1"
                data-testid="button-video-next-chapter"
              >
                التالي
                <ChevronLeft className="w-4 h-4 mr-2" />
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </motion.div>
    </div>
  );
}
