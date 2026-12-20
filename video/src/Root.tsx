import {Composition} from 'remotion';
import {PetaSebaran} from './PetaSebaran';
import {skemaPeta} from './skema';

// defaultProps = isi public/data/titik-contoh.json (DATA CONTOH). Render data nyata dengan --props.
export const RemotionRoot: React.FC = () => {
	return (
		<Composition
			id="PetaSebaran"
			component={PetaSebaran}
			schema={skemaPeta}
			durationInFrames={1170}
			fps={30}
			width={1920}
			height={1080}
			defaultProps={{
				contoh: true,
				tanggal_data: '2026-12-19',
				alamat_portal: '',
				status_siaga: 'Normal',
				titik: [
						{nama_lokasi: 'Titik contoh Martapura', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41302, lng: 114.84173, total_unit: 12},
						{nama_lokasi: 'Titik contoh Gambut', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Gambut', lat: -3.43339, lng: 114.64917, total_unit: 4},
						{nama_lokasi: 'Titik contoh Aluh-Aluh', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Aluh-Aluh', lat: -3.45253, lng: 114.53752, total_unit: 3},
						{nama_lokasi: 'Titik contoh Karang Intan', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Karang Intan', lat: -3.48594, lng: 114.9701, total_unit: 5},
						{nama_lokasi: 'Titik contoh Aranio', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Aranio', lat: -3.52207, lng: 115.15558, total_unit: 2},
						{nama_lokasi: 'Titik contoh Astambul', jenis_lokasi: 'Kantor', kecamatan: 'Astambul', lat: -3.33523, lng: 114.89184, total_unit: 6},
						{nama_lokasi: 'Titik contoh Simpang Empat', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Simpang Empat', lat: -3.2471, lng: 115.04538, total_unit: 4},
						{nama_lokasi: 'Titik contoh Sungai Tabuk', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Sungai Tabuk', lat: -3.30545, lng: 114.70585, total_unit: 3},
						{nama_lokasi: 'Titik contoh Pengaron', jenis_lokasi: 'Kantor', kecamatan: 'Pengaron', lat: -3.31037, lng: 115.15388, total_unit: 7},
				],
			}}
		/>
	);
};
