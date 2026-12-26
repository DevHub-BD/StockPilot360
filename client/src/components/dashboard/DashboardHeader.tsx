export default function DashboardHeader() {
    return (
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
                <h1 className="text-2xl font-bold text-gray-900">
                    Dashboard Overview
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                    Welcome back! Here is what&apos;s happening with your business.
                </p>
            </div>

            {/* <div className="text-sm text-gray-500">
                {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                })}
            </div> */}
        </div>
    );
}