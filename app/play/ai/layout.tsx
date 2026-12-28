import WinAchievements from "./WinAchievements";

export default function PlayAiLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <WinAchievements />
    </>
  );
}
