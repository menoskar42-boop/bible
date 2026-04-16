import { useState, useEffect } from 'react';
import { Switch, Route } from 'wouter';
import { queryClient } from './lib/queryClient';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Layout } from '@/components/layout/Layout';
import { SEOHead } from '@/components/SEOHead';
import Home from '@/pages/Home';
import Bible from '@/pages/Bible';
import Plans from '@/pages/Plans';
import Emotions from '@/pages/Emotions';
import Kids from '@/pages/Kids';
import Highlights from '@/pages/Highlights';
import Premium from '@/pages/Premium';
import Search from '@/pages/Search';
import About from '@/pages/About';
import Privacy from '@/pages/Privacy';
import Contact from '@/pages/Contact';
import MinistryAuth from '@/pages/MinistryAuth';
import Groups from '@/pages/Groups';
import GroupCreate from '@/pages/GroupCreate';
import GroupJoin from '@/pages/GroupJoin';
import GroupView from '@/pages/GroupView';
import GroupChat from '@/pages/GroupChat';
import Churches from '@/pages/Churches';
import ChurchView from '@/pages/ChurchView';
import ChurchRequest from '@/pages/ChurchRequest';
import AdminDashboard from '@/pages/AdminDashboard';
import Terms from '@/pages/Terms';
import Challenge from '@/pages/Challenge';
import NotFound from '@/pages/not-found';

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/bible" component={Bible} />
      <Route path="/plans" component={Plans} />
      <Route path="/emotions" component={Emotions} />
      <Route path="/kids" component={Kids} />
      <Route path="/highlights" component={Highlights} />
      <Route path="/premium" component={Premium} />
      <Route path="/search" component={Search} />
      <Route path="/about" component={About} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/contact" component={Contact} />
      <Route path="/ministry-auth" component={MinistryAuth} />
      <Route path="/groups" component={Groups} />
      <Route path="/groups/create" component={GroupCreate} />
      <Route path="/groups/join" component={GroupJoin} />
      <Route path="/group/:groupId" component={GroupView} />
      <Route path="/group/:groupId/chat" component={GroupChat} />
      <Route path="/church" component={Churches} />
      <Route path="/church/:churchId" component={ChurchView} />
      <Route path="/church-request" component={ChurchRequest} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/terms" component={Terms} />
      <Route path="/challenge" component={Challenge} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [isDark, setIsDark] = useState(false);
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    try {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      setIsDark(prefersDark);
      if (prefersDark) {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {
      console.log("Theme detection error:", e);
    }
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    document.documentElement.classList.toggle('dark');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SEOHead />
        <Toaster />
        <SonnerToaster position="top-center" dir="rtl" />
        <Layout isPremium={isPremium} onToggleTheme={toggleTheme} isDark={isDark}>
          <Router />
        </Layout>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
