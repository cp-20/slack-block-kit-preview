import { render } from "preact";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/lato/400.css";
import "@fontsource/lato/400-italic.css";
import "@fontsource/lato/700.css";
import "@fontsource/lato/700-italic.css";
import "@fontsource/lato/900.css";
import "./styles.css";
import "./slack.css";
import { App } from "./App";

document.getElementById("static-intro")?.remove();
render(<App />, document.getElementById("app")!);
