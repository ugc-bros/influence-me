"use client";

import { CreatorInbox } from "./CreatorInbox";
import { CreatorSettings } from "./CreatorSettings";
import { SampleOnly } from "./SampleOnly";

export function CreatorInboxView() {
  return <SampleOnly title={["Inbox", "Inbox"]}><CreatorInbox /></SampleOnly>;
}

export function CreatorSettingsView() {
  return <CreatorSettings />;
}
