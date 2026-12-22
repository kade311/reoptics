import { Link } from 'react-router'
import { useTitle } from '../store'

export default function NotFound() {
  useTitle('Stranica nije pronađena')
  return <div className="wrap page narrow"><h1>Ove stranice nema</h1><p className="lead">Link je možda star ili je proizvod povučen iz ponude.</p><Link to="/prodavnica" className="btn">Idi u prodavnicu</Link></div>
}
