import { useState } from 'react';
import { useAuth } from './AuthContext';
import { LoginPage } from './pages/LoginPage';
import { Dashboard } from './pages/Dashboard';
import { About } from './components/About';
import { Loader } from './components/Loader';

function App() {
  const { user, isGuest, loading, error } = useAuth();
  const [currentView, setCurrentView] = useState<'dashboard' | 'about'>('dashboard');

  if (loading) {
    return <Loader />;
  }

  if (error && !isGuest) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center">
        <div className="text-center text-red-400">
          <h1 className="text-2xl font-bold mb-4">Error</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!user && !isGuest) {
    return <LoginPage />;
  }

  // The dashboard stays mounted behind About because guest data only lives in its state.
  return (
    <>
      {currentView === 'about' && <About onBack={() => setCurrentView('dashboard')} />}
      <div hidden={currentView === 'about'}>
        <Dashboard onOpenAbout={() => setCurrentView('about')} />
      </div>
    </>
  );
}

export default App;
