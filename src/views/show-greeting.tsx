import { useUser } from "skybridge/web";
import { useToolInfo } from "../helpers.js";
import "../index.css";

export default function ShowGreeting() {
  const { output } = useToolInfo<"show_greeting">();
  const { theme } = useUser();

  return <h1 style={{ colorScheme: theme }}>{output?.message}</h1>;
}
