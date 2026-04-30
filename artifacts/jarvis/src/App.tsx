import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import { BootSplash } from "@/components/boot-splash";
import { AuthGate } from "@/components/auth-gate";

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

// If any API call returns 401 (session expired, server restarted, cookie
// rotated, etc.) tell the AuthGate to drop the user back to the login screen
// instead of leaving them staring at a stale UI full of failed queries.
function on401(err: unknown) {
  const status =
    typeof err === "object" && err !== null && "response" in err
      ? (err as { response?: { status?: number } }).response?.status
      : typeof err === "object" && err !== null && "status" in err
        ? (err as { status?: number }).status
        : undefined;
  if (status === 401) {
    window.dispatchEvent(new Event("haean:unauthorized"));
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    }
  },
  queryCache: new QueryCache({ onError: on401 }),
  mutationCache: new MutationCache({ onError: on401 }),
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
        <AuthGate>
          <BootSplash />
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
        </AuthGate>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
