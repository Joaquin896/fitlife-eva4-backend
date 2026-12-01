import { Link, NavLink } from "react-router-dom";

import { useClicAnimado } from "../lib/transiciones";

/** <Link> cuya navegación se anima con una View Transition. */
export function LinkAnimado({ to, ...props }) {
  return <Link to={to} onClick={useClicAnimado(to)} {...props} />;
}

/** <NavLink> del menú lateral, con la misma animación. */
export function NavLinkAnimado({ to, onClick, ...props }) {
  const clic = useClicAnimado(to);
  return (
    <NavLink
      to={to}
      onClick={(e) => {
        onClick?.(e);
        clic(e);
      }}
      {...props}
    />
  );
}
