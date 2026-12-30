import ChartContainer from "./ChartContainer";

export default function BarChart({ label = "Breakdown" }: { label?: string }) {
  return (
    <ChartContainer title={label}>
      <div className="h-48 rounded-lg bg-slate-50" />
    </ChartContainer>
  );
}
