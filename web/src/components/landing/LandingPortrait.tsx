import { CrewFigure, LeadFigure } from "./CrewMotion";

export const crew = [
  ["Chief of Staff", "Coordinate", "I break down your request and bring in the right teammates.", "#e5d8ff"],
  ["Planner", "Plan", "I turn your goal into steps you can review and edit.", "#ffe1c4"],
  ["Researcher", "Explore", "I look through project files and gather context for the team.", "#cdeaff"],
  ["Worker", "Build", "I prepare changes in an isolated workspace so you can compare versions.", "#c6f1de"],
  ["Validator", "Test", "I run checks and send failing cases back to the worker.", "#fbd9ea"],
  ["Security", "Inspect", "I look for sensitive files and suspicious instructions before changes go out.", "#ffedb7"],
  ["Risk assessor", "Approve", "I flag risky actions and wait for your decision before proceeding.", "#dadfff"],
] as const;

export function LandingPortrait({index}: {index: number}) {
  return index === 0 ? <LeadFigure/> : <CrewFigure index={index}/>;
}
