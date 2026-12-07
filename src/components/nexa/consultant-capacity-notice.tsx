import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, MessageSquare } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getMyConsultantCapacity } from "@/lib/queue/queue.functions";

export function ConsultantCapacityNotice({ userId }: { userId: string }) {
  const getCapacity = useServerFn(getMyConsultantCapacity);
  const { data } = useQuery({
    queryKey: ["consultant-capacity", userId],
    queryFn: () => getCapacity({}),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
  if (!data) return null;
  return (
    <Alert variant={data.atLimit ? "destructive" : "default"} className="mb-4">
      {data.atLimit ? <AlertTriangle className="size-4" /> : <MessageSquare className="size-4" />}
      <AlertTitle>{data.load} de {data.limit} atendimentos abertos</AlertTitle>
      <AlertDescription>
        {data.atLimit
          ? "Você atingiu seu limite e não receberá novos leads pelo rodízio. Encerre os atendimentos finalizados para voltar a receber."
          : `Você pode receber mais ${data.remaining} atendimentos. Encerre as conversas finalizadas para manter espaço para novos leads.`}
        {data.atLimit ? (
          <Button asChild variant="outline" size="sm" className="mt-2">
            <Link to="/conversas"><MessageSquare className="size-4" /> Ver minhas conversas</Link>
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}