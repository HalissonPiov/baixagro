import { Link } from 'react-router'
import { Camera, ChevronRight, TrendingUp, Banknote } from 'lucide-react'
import { Modal } from '@/shared/ui/UI'
import { CowIcon } from '@/features/herd/components/CattleIcons'

/**
 * "O que você quer registrar?": os quatro registros do dia a dia num lugar só, aberto pelo
 * botão "Registrar" da barra lateral e do menu inferior do celular. Cada opção leva à tela
 * que já faz o registro; nada é gravado aqui.
 */
export default function RegisterMenu({
  open,
  onClose,
  base,
}: {
  open: boolean
  onClose: () => void
  /** Prefixo da propriedade ativa: /fazenda/:id */
  base: string
}) {
  const options = [
    {
      to: `${base}/custos/nova-compra`,
      icon: Camera,
      title: 'Compra ou gasto',
      text: 'Tire foto da nota ou lance sem nota',
    },
    {
      to: `${base}/vendas?acao=registrar`,
      icon: Banknote,
      title: 'Venda de animais',
      text: 'Lote ou animal vendido, com preço e peso',
    },
    {
      to: `${base}/rebanho/novo`,
      icon: CowIcon,
      title: 'Animal ou lote',
      text: 'Gado que entrou na propriedade',
    },
    {
      to: `${base}/mercado?acao=registrar`,
      icon: TrendingUp,
      title: 'Cotação da arroba',
      text: 'O preço do boi gordo de hoje',
    },
  ]
  return (
    <Modal open={open} onClose={onClose} title="O que você quer registrar?">
      <nav className="register-menu" aria-label="Registrar">
        {options.map(({ to, icon: Icon, title, text }) => (
          <Link key={to} to={to} className="register-menu__item" onClick={onClose}>
            <span className="register-menu__icon" aria-hidden="true">
              <Icon />
            </span>
            <span className="register-menu__text">
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
            <ChevronRight className="register-menu__chevron" aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </Modal>
  )
}
