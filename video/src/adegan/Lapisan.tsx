// Elemen yang hadir di banyak frame: tag DATA CONTOH, kredit peta, status siaga.
import {Interactive} from 'remotion';
import {HURUF, W} from '../tema';
import {LabelGudang} from './LabelGudang';

export const TagContoh: React.FC = () => (
	<Interactive.Div
		name="Tag data contoh"
		style={{position: 'absolute', top: 40, right: 48, zIndex: 50}}
	>
		<LabelGudang isi={W.aksenLembut} tepi={W.aksen} tebal={3} potong={16}>
			<div
				style={{
					padding: '12px 26px 12px 20px',
					fontFamily: HURUF,
					fontSize: 30,
					fontWeight: 700,
					color: W.tinta,
					whiteSpace: 'nowrap',
				}}
			>
				DATA CONTOH, bukan data resmi
			</div>
		</LabelGudang>
	</Interactive.Div>
);

export const KreditPeta: React.FC<{opacity: number}> = ({opacity}) => (
	<Interactive.Div
		name="Kredit peta"
		style={{
			position: 'absolute',
			right: 24,
			bottom: 14,
			padding: '4px 10px',
			backgroundColor: W.kertas,
			border: `1px solid ${W.garis}`,
			color: W.tinta2,
			fontFamily: HURUF,
			fontSize: 17,
			lineHeight: 1.35,
			textAlign: 'right',
			zIndex: 40,
			opacity,
		}}
	>
		© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Batas: idn-area-boundary.<br />
		Elevasi: AWS Terrain Tiles (SRTM, GMTED2010: USGS; ETOPO1: NOAA)
	</Interactive.Div>
);
