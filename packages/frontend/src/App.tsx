import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './hooks/useAuth';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { BusinessesPage } from './pages/Businesses';
import { LocationsPage } from './pages/Locations';
import { EmployeesPage } from './pages/Employees';
import { SchedulingPage } from './pages/Scheduling';
import { ProfilePage } from './pages/Profile';
import { UsersPage } from './pages/Users';
import { PublicSchedulePage } from './pages/PublicSchedule';
import { EmployeeSchedulePage } from './pages/EmployeeSchedule';
import { LocationDetailPage } from './pages/LocationDetail';
import { EmployeeDetailPage } from './pages/EmployeeDetail';
import { UserDetailPage } from './pages/UserDetail';
import { MyAbsencesPage } from './pages/MyAbsences';
import { MeetingsPage } from './pages/Meetings';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/public/schedule" element={<PublicSchedulePage />} />
            <Route path="/public/schedule/:locationId" element={<PublicSchedulePage />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="/businesses" element={<BusinessesPage />} />
              <Route path="/locations" element={<LocationsPage />} />
              <Route path="/locations/:id" element={<LocationDetailPage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/users/:id" element={<UserDetailPage />} />
              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/employees/:id" element={<EmployeeDetailPage />} />
              <Route path="/scheduling" element={<SchedulingPage />} />
              <Route path="/meetings" element={<MeetingsPage />} />
              <Route path="/my-schedule" element={<EmployeeSchedulePage />} />
              <Route path="/my-absences" element={<MyAbsencesPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
