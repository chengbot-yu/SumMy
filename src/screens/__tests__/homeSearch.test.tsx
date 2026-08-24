import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import HomeScreen from '../HomeScreen';

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (cb: () => void) => { cb(); },
}));

jest.mock('../../theme/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../theme/theme').lightTheme }),
}));

describe('Home search entry', () => {
  it('navigates to Search screen on submit with keyword', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<HomeScreen />);
    });

    const input = tree.root.findByType(TextInput);
    await act(async () => {
      input.props.onChangeText('二次函数');
    });
    await act(async () => {
      input.props.onSubmitEditing();
    });

    expect(mockNavigate).toHaveBeenCalledWith('Search', { keyword: '二次函数' });
  });
});
