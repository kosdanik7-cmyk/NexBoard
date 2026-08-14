import { transaction, query } from "../database/pool.js";
import { workspaceEntitlements, workspacePlan } from "../storage/entitlements.js";
import { ApiError } from "../utilities/errors.js";
import { invokeValentara } from "./valentara.js";

type MeteredInput = {
  workspaceId: string;
  userId: string;
  prompt: string;
  maxTokens: number;
  mode?: "act" | "discussion";
  maximumCostUnits?: number;
};

/** Atomic AI request/token reservation shared by interactive and background AI. */
export async function runMeteredValentara(input: MeteredInput) {
  const entitlements = await workspaceEntitlements(input.workspaceId);
  const plan = await workspacePlan(input.workspaceId);
  const period = new Date(); period.setUTCDate(1); period.setUTCHours(0, 0, 0, 0);
  const tokenReservation = Math.ceil(input.prompt.length / 4) + input.maxTokens;
  if (input.maximumCostUnits != null && (input.maximumCostUnits <= 0 || tokenReservation > input.maximumCostUnits)) {
    throw new ApiError(409, "AI_ACTION_BUDGET_EXCEEDED", "This AI action exceeds its explicit processing budget.", { required: tokenReservation, budget: input.maximumCostUnits });
  }
  const requestLimit = Number(entitlements.ai_monthly_requests || 0);
  const tokenLimit = Number(entitlements.ai_monthly_tokens || 0);
  await transaction(async (client) => {
    await client.query(`insert into ai_usage(workspace_id,user_id,period_start) values($1,$2,$3::date) on conflict do nothing`, [input.workspaceId, input.userId, period.toISOString()]);
    const result = await client.query<{ requests: string; input_tokens: string; output_tokens: string; reserved_tokens: string }>(
      `select requests::text,input_tokens::text,output_tokens::text,reserved_tokens::text from ai_usage
       where workspace_id=$1 and user_id=$2 and period_start=$3::date for update`, [input.workspaceId, input.userId, period.toISOString()],
    );
    const usage = result.rows[0];
    if (!usage) throw new ApiError(500, "AI_RESERVATION_FAILED", "Valentara usage could not be reserved.");
    if (requestLimit > 0 && Number(usage.requests) >= requestLimit) throw new ApiError(403, "AI_LIMIT_REACHED", "The monthly AI request allowance has been reached.");
    if (tokenLimit > 0 && Number(usage.input_tokens) + Number(usage.output_tokens) + Number(usage.reserved_tokens) + tokenReservation > tokenLimit) {
      throw new ApiError(403, "AI_TOKEN_LIMIT_REACHED", "The monthly AI processing allowance has been reached.");
    }
    await client.query(`update ai_usage set requests=requests+1,reserved_tokens=reserved_tokens+$4,updated_at=now()
      where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [input.workspaceId, input.userId, period.toISOString(), tokenReservation]);
  });
  try {
    const result = await invokeValentara({ prompt: input.prompt, maxTokens: input.maxTokens, mode: input.mode }, plan.planId);
    await query(`update ai_usage set reserved_tokens=greatest(0,reserved_tokens-$4),input_tokens=input_tokens+$5,output_tokens=output_tokens+$6,updated_at=now()
      where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [input.workspaceId, input.userId, period.toISOString(), tokenReservation, result.usage.inputTokens, result.usage.outputTokens]);
    return result;
  } catch (error) {
    await query(`update ai_usage set requests=greatest(0,requests-1),reserved_tokens=greatest(0,reserved_tokens-$4),updated_at=now()
      where workspace_id=$1 and user_id=$2 and period_start=$3::date`, [input.workspaceId, input.userId, period.toISOString(), tokenReservation]).catch(() => {});
    throw error;
  }
}
