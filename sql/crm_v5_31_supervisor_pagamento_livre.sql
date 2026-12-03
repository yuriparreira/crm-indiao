-- CRM v5.31 · 03/12/2026 · Comercial · pedido do Yuri
-- Supervisor (e gestor) sem restrição comercial no pagamento: todas as formas habilitadas no Tiny (inclusive as ocultas no app)
-- e qualquer prazo, sem as travas de prazo da loja, prazo livre do vendedor, 1º pedido à vista, loja bloqueada,
-- título vencido e limite de crédito. Continuam valendo: teto de desconto (5%), pedido mínimo e estoque.
do $m$
declare s text; s0 text;
begin
  select pg_get_functiondef('pedido_salvar(jsonb)'::regprocedure) into s; s0 := s;
  s := replace(s, 'v_dias int[]; v_lim int;', 'v_dias int[]; v_lim int; v_livre boolean := meu_papel() = ''gestor'' or coalesce(meu_supervisor(), false);');
  s := replace(s, 'if v_forma is not null and (not (v_forma = any (v_cfg.formas_tiny)) or v_forma = any (v_cfg.formas_ocultas)) then',
                  'if v_forma is not null and (not (v_forma = any (v_cfg.formas_tiny)) or (v_forma = any (v_cfg.formas_ocultas) and not v_livre)) then');
  s := replace(s, E'if v_prazo is not null then\n      if v_cond.condicoes is not null', E'if v_prazo is not null and not v_livre then\n      if v_cond.condicoes is not null');
  if s = s0 or position('v_livre boolean' in s) = 0 or position('and not v_livre)) then' in s) = 0 or position('v_prazo is not null and not v_livre' in s) = 0 then
    raise exception 'pedido_salvar: trecho esperado não encontrado';
  end if;
  execute s;
end $m$;
