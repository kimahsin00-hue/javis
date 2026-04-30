import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import { BootSplash } from "@/components/boot-splash";

// Pages
import HudPage from "@/pages/hud";
import ToolsPage from "@/pages/tools";
import ShortcutsPage from "@/pages/shortcuts";
import SettingsPage from "@/pages/settings";
import NotesPage from "@/pages/notes";
import IocPage from "@/pages/ioc";
import LabPage from "@/pages/lab";
import NewsPage from "@/pages/news";
import WatchlistPage from "@/pages/watchlist";
import CalendarPage from "@/pages/calendar";
import NotFound from "@/pages/not-found";
import { useWatchlistPoller } from "@/lib/watchlist-poller";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    }
  }
});

function Router() {
  useWatchlistPoller();
  return (
    <Layout>
      <Switch>
        <Route path="/" component={HudPage} />
        <Route path="/tools" component={ToolsPage} />
        <Route path="/tools/:tool" component={ToolsPage} />
        <Route path="/shortcuts" component={ShortcutsPage} />
        <Route path="/notes" component={NotesPage} />
        <Route path="/ioc" component={IocPage} />
        <Route path="/lab" component={LabPage} />
        <Route path="/news" component={NewsPage} />
        <Route path="/watchlist" component={WatchlistPage} />
        <Route path="/calendar" component={CalendarPage} />
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BootSplash />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
