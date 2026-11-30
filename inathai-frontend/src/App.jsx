import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import Layout from './components/Layout'
import { LoadingState } from './components/StateBlocks'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import RecoverPasswordPage from './pages/RecoverPasswordPage'
import ProfilePage from './pages/ProfilePage'
import ManagerDashboardPage from './pages/ManagerDashboardPage'
import CatalogPage from './pages/CatalogPage'
import InventoryPage from './pages/InventoryPage'
import CheckoutPage from './pages/CheckoutPage'
import OrdersPage from './pages/OrdersPage'
import PaymentsPage from './pages/PaymentsPage'
import TimeSlotsPage from './pages/TimeSlotsPage'
import AppointmentsPage from './pages/AppointmentsPage'
import WaitlistPage from './pages/WaitlistPage'

function RoleHomeRedirect() {
  const { isAuthenticated, isManager, loading } = useAuth()
  if (loading) {
    return (
      <div className="auth-shell">
        <LoadingState label="Checking InaThai session..." />
      </div>
    )
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  return <Navigate to={isManager ? '/manager/dashboard' : '/catalog'} replace />
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, isManager, loading } = useAuth()
  if (loading) {
    return (
      <div className="auth-shell">
        <LoadingState label="Checking InaThai session..." />
      </div>
    )
  }
  if (isAuthenticated) {
    return <Navigate to={isManager ? '/manager/dashboard' : '/catalog'} replace />
  }
  return children
}

export function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, role, isManager, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="auth-shell">
        <LoadingState label="Verifying credentials..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to={isManager ? '/manager/dashboard' : '/catalog'} replace />
  }

  return children
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Routes>
            {/* Public Auth Routes */}
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/recover-password"
              element={
                <PublicOnlyRoute>
                  <RecoverPasswordPage />
                </PublicOnlyRoute>
              }
            />

            {/* Authenticated Shell */}
            <Route
              element={
                <ProtectedRoute allowedRoles={['Customer', 'StoreManager']}>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<RoleHomeRedirect />} />

              {/* Customer Routes */}
              <Route
                path="/catalog"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CatalogPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/appointments"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <AppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/waitlist"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <WaitlistPage />
                  </ProtectedRoute>
                }
              />

              {/* Store Manager Routes */}
              <Route
                path="/manager/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <ManagerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/inventory"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/orders"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/payments"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <PaymentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/time-slots"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <TimeSlotsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/appointments"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <AppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager/waitlist"
                element={
                  <ProtectedRoute allowedRoles={['StoreManager']}>
                    <WaitlistPage />
                  </ProtectedRoute>
                }
              />

              {/* Shared Profile Route */}
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            {/* Fallback — Hide unauthorized or unknown paths */}
            <Route path="*" element={<RoleHomeRedirect />} />
          </Routes>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
