import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import RequireAuth from './features/auth/RequireAuth.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import AppShell from './AppShell.jsx';
import CalendarPage from './features/schedules/calendar/CalendarPage.jsx';
import ScheduleListPage from './features/schedules/list/ScheduleListPage.jsx';
import CategoryPage from './features/categories/CategoryPage.jsx';
import ScheduleFormPage from './features/schedules/form/ScheduleFormPage.jsx';
import SharePage from './features/shares/SharePage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/list" element={<ScheduleListPage />} />
          <Route path="/schedules/new" element={<ScheduleFormPage key="new" />} />
          <Route path="/schedules/:scheduleId" element={<ScheduleFormPage key="edit" />} />
          <Route path="/categories" element={<CategoryPage />} />
          <Route path="/share/*" element={<SharePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/calendar" replace />} />
      </Routes>
    </AuthProvider>
  );
}
