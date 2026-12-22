import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/lexend'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, useRouteError } from 'react-router'
import Booking from './pages/Booking'
import Cart from './pages/Cart'
import Home from './pages/Home'
import { About, Delivery, Privacy, Services, Track, TryPage } from './pages/Misc'
import NotFound from './pages/NotFound'
import ProductPage from './pages/Product'
import ShopPage from './pages/Shop'
import { CartProvider, ShopProvider } from './store'
import './styles.css'
import { Layout } from './ui'

const Admin = lazy(() => import('./admin/Admin'))

function Crash() {
  console.error(useRouteError())
  return <div className="boot"><p>Nešto je pošlo po zlu na ovoj stranici.</p><button className="btn" onClick={() => location.assign('/')}>Nazad na početnu</button></div>
}

const router = createBrowserRouter([
  {
    element: <Layout />, errorElement: <Crash />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/prodavnica', element: <ShopPage /> },
      { path: '/proizvod/:slug', element: <ProductPage /> },
      { path: '/probaj', element: <TryPage /> },
      { path: '/usluge', element: <Services /> },
      { path: '/zakazivanje', element: <Booking /> },
      { path: '/korpa', element: <Cart /> },
      { path: '/narudzba', element: <Track /> },
      { path: '/o-nama', element: <About /> },
      { path: '/dostava', element: <Delivery /> },
      { path: '/privatnost', element: <Privacy /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/admin/*', errorElement: <Crash />, element: <Suspense fallback={<div className="boot">Učitavanje…</div>}><Admin /></Suspense> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode><ShopProvider><CartProvider><RouterProvider router={router} /></CartProvider></ShopProvider></StrictMode>,
)
