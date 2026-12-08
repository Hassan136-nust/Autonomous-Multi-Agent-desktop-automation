import type { ReactNode } from "react";
import { HoverSidebar } from "./HoverSidebar";
import "@/app/github/workspace.css";
import "@/app/github/verified-fix/workbench.css";

export function TaskWorkspace({title,section,intro,icon,children}:{title:string;section:string;intro:string;icon:ReactNode;children:ReactNode}){
  return <main className="gh-work"><HoverSidebar/><div className="gh-shell fix-shell">
    <header className="gh-hero"><div className="gh-orbits" aria-hidden="true"><i/><i/><i/>{icon}</div>
      <div className="gh-intro"><small>HUNTR / {section}</small><h1>{title}</h1><p>{intro}</p></div></header>
    {children}</div></main>;
}
