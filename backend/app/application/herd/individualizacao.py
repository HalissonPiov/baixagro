"""Separar um animal do lote: ele vira um registro individual (RF03, RF07, RN17, RN32).

Serve para o animal que adoeceu ou passou a ter gastos só dele. O animal sai do lote por uma
movimentação de individualização, que leva a parte do custo médio por cabeça daquele dia, e
nasce um registro individual com esse valor como custo de aquisição. Daí em diante os custos
e a venda dele são só dele. A separação não se desfaz.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.application.erros import Conflito, DadosInvalidos, NaoEncontrado
from app.application.herd.animais import ANIMAL_FORA_DO_ESTOQUE, ANIMAL_NAO_ENCONTRADO, _em_estoque
from app.application.herd.casos_de_uso import (
    RegistroComAnimais,
    RegistroNaoEncontrado,
    _editavel,
    _identificacao_livre,
    _salvar,
    obter_registro,
)
from app.application.sales.casos_de_uso import recalcular_custo_alocado
from app.domain.herd.enums import ModoRegistro, TipoMovimentacao
from app.infrastructure.database.models import (
    Animal,
    MovimentacaoEstoque,
    Pesagem,
    RegistroEstoque,
)
from app.infrastructure.repositories.registros import RegistroRepository

__all__ = ["DadosDaIndividualizacao", "individualizar_animal"]


@dataclass(frozen=True)
class DadosDaIndividualizacao:
    identificacao: str
    data_separacao: date


def individualizar_animal(
    session: Session,
    propriedade_id: int,
    registro_id: int,
    animal_id: int,
    usuario_id: int,
    dados: DadosDaIndividualizacao,
    hoje: date,
) -> RegistroComAnimais:
    """Devolve o novo registro individual, com o animal e o custo que ele levou."""
    repositorio = RegistroRepository(session)
    resumo = repositorio.obter(propriedade_id, registro_id)
    if resumo is None:
        raise RegistroNaoEncontrado
    _editavel(resumo)
    lote = resumo.registro
    if lote.modo_registro is not ModoRegistro.LOTE:
        raise Conflito(None, "Só um animal de um lote pode ser separado dele.")
    if resumo.saldo < 2:
        raise Conflito(None, "O lote tem só um animal em estoque: não há o que separar.")

    (animal,) = repositorio.animais_por_id(registro_id, [animal_id]) or (None,)
    if animal is None:
        raise NaoEncontrado(ANIMAL_NAO_ENCONTRADO)
    if not _em_estoque(animal):
        raise Conflito(None, ANIMAL_FORA_DO_ESTOQUE)

    identificacao = dados.identificacao.strip()
    if not identificacao:
        raise DadosInvalidos("identificacao", "Informe um nome para o animal.")
    _identificacao_livre(repositorio, propriedade_id, identificacao)
    if dados.data_separacao > hoje:
        raise DadosInvalidos("data_separacao", "A data da separação não pode ser futura.")
    if dados.data_separacao < lote.data_formacao:
        raise DadosInvalidos(
            "data_separacao", "A separação não pode ser antes da formação do registro."
        )

    movimentacao = MovimentacaoEstoque(
        registro_estoque_id=registro_id,
        tipo=TipoMovimentacao.INDIVIDUALIZACAO,
        data_movimentacao=dados.data_separacao,
        quantidade=1,
        custo_aquisicao=Decimal(0),
        observacao=f"Separado como {identificacao}"[:200],
        criado_por=usuario_id,
    )
    session.add(movimentacao)
    session.flush()
    animal.movimentacao_baixa_id = movimentacao.id
    try:
        recalcular_custo_alocado(session, registro_id)
    except DadosInvalidos as erro:
        session.rollback()
        raise DadosInvalidos(
            "data_separacao",
            "Nesta data o saldo do lote ficaria negativo. Confira as vendas e baixas.",
        ) from erro

    novo = RegistroEstoque(
        propriedade_id=propriedade_id,
        identificacao=identificacao,
        modo_registro=ModoRegistro.INDIVIDUAL,
        data_formacao=dados.data_separacao,
        origem=lote.origem,
        custo_aquisicao=movimentacao.custo_transferido,
        observacao=animal.observacao,
        situacao_producao=lote.situacao_producao,
    )
    # O brinco é único na propriedade: passa para o novo cadastro do animal.
    brinco, animal.brinco = animal.brinco, None
    session.flush()
    copia = Animal(
        nome=animal.nome,
        brinco=brinco,
        sexo=animal.sexo,
        raca=animal.raca,
        cor=animal.cor,
        data_nascimento=animal.data_nascimento,
        nascimento_estimado=animal.nascimento_estimado,
        peso_inicial_kg=animal.peso_inicial_kg,
        pasto_id=animal.pasto_id,
        observacao=animal.observacao,
    )
    repositorio.adicionar(novo, [copia])
    # O histórico de pesagens acompanha o animal.
    session.execute(
        update(Pesagem).where(Pesagem.animal_id == animal.id).values(animal_id=copia.id)
    )
    _salvar(session)
    return obter_registro(session, propriedade_id, novo.id)
