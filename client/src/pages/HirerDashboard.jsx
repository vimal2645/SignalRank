export default function HirerDashboard({ user, profile }) {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-6 space-y-6">
      <div className="max-w-2xl w-full p-10 rounded-3xl bg-gray-900/50 border border-gray-800 backdrop-blur-sm">
        <div className="w-16 h-16 rounded-full bg-purple-500/20 flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(168,85,247,0.3)]">
          <span className="text-2xl">🚀</span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-4">
          Welcome to the SignalRank Talent Network
        </h1>
        <p className="text-xl text-gray-400">
          Candidate search capabilities are coming soon.
        </p>
        <p className="text-gray-500 mt-8 text-sm">
          Logged in as {profile?.full_name || user?.email}
        </p>
      </div>
    </div>
  );
}
