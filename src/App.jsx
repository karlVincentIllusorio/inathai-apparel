import { Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import PasswordRecovery from './pages/PasswordRecovery'
import EditAccount from './pages/EditAccount'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/password-recovery" element={<PasswordRecovery />} />
      <Route path="/account/edit" element={<EditAccount />} />
    </Routes>
  )
}