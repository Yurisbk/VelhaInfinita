import { Link } from 'react-router-dom';

const link = 'underline-offset-4 hover:text-white hover:underline';

export default function Footer() {
  return (
    <footer className="border-t border-white/10 text-white/50 text-xs">
      <nav aria-label="Informações legais" className="max-w-4xl mx-auto px-4 py-4 flex flex-wrap justify-center gap-x-6 gap-y-2">
        <Link to="/privacidade" className={link}>Política de privacidade</Link>
        <Link to="/excluir-dados" className={link}>Excluir meus dados</Link>
      </nav>
    </footer>
  );
}
