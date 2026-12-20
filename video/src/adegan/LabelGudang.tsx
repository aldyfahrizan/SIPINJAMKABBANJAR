// Motif identitas "label gudang": persegi, sudut kanan-atas terpotong, garis tepi tipis.
import {W} from '../tema';

export const LabelGudang: React.FC<{
	children: React.ReactNode;
	potong?: number;
	isi?: string;
	tepi?: string;
	tebal?: number;
	style?: React.CSSProperties;
}> = ({children, potong = 14, isi = W.kertas, tepi = W.garis, tebal = 2, style}) => {
	const bentuk = `polygon(0 0, calc(100% - ${potong}px) 0, 100% ${potong}px, 100% 100%, 0 100%)`;
	return (
		<div style={{position: 'relative', display: 'inline-block', ...style}}>
			<div style={{position: 'absolute', inset: 0, background: tepi, clipPath: bentuk}} />
			<div
				style={{
					position: 'relative',
					margin: tebal,
					background: isi,
					clipPath: `polygon(0 0, calc(100% - ${potong - tebal * 0.6}px) 0, 100% ${potong - tebal * 0.6}px, 100% 100%, 0 100%)`,
				}}
			>
				{children}
			</div>
		</div>
	);
};
